#!/usr/bin/env node
import mongoose from "mongoose";
import { existsSync, readFileSync } from "node:fs";
import { parseArgs, parseEnv } from "node:util";
import { type App, loadApp } from "./app.ts";
import { readBackup, writeBackup } from "./backup.ts";
import {
  countZones,
  differences,
  type Figures,
  emptyStartingPlaces,
  newFigures,
  type NewMatch,
  oldFigures,
  resultOf,
  unlistedRallies,
} from "./figures.ts";
import { convertMatch, formatOf, type OldMatch, RALLY } from "./old-format.ts";
import { describeError, Stop } from "./stop.ts";

const USAGE = `Usage: node scripts/migrations/rally-actions/index.ts <variable> [options]

  <variable>             environment variable with the connection string, read
                         from the environment or, alone, from ./.env.local
  --delete <match id>    leave this match out and delete it
  --restore <file>       put the matches of a backup back instead
  --apply <database>     write; without it, nothing is written
  --backup <new file>    where the backup goes; required to convert`;
const ENV_FILE = ".env.local";
const MATCHES = "games";
const PAGE = 50;

const { BSON } = mongoose.mongo;

type Stored = { id: string; bytes: Buffer; match: OldMatch };
type Change = { id: string; from?: Buffer; to?: Buffer };
type Options = {
  apply?: string;
  backup?: string;
  delete?: string;
  restore?: string;
};

const plural = (count: number) => `${count} match${count === 1 ? "" : "es"}`;

const toBytes = (match: object) => Buffer.from(BSON.serialize(match));

const withStoredTypes = (bytes: Buffer) =>
  BSON.deserialize(bytes, { promoteValues: false });

const toStored = (bytes: Buffer): Stored => {
  const match = BSON.deserialize(bytes) as OldMatch;
  return { id: String(match._id), bytes, match };
};

const convertedBytes = (match: OldMatch) => toBytes(convertMatch(match).match);

const collection = () => mongoose.connection.db!.collection(MATCHES);

async function readStored(
  session?: mongoose.mongo.ClientSession,
): Promise<Stored[]> {
  const raw = await collection()
    .find({}, { raw: true, session })
    .sort({ _id: 1 })
    .toArray();
  return raw.map((bytes) => toStored(Buffer.from(bytes as unknown as Buffer)));
}

function connectionString(variable: string) {
  const fromFile = () =>
    existsSync(ENV_FILE)
      ? parseEnv(readFileSync(ENV_FILE, "utf8"))[variable]
      : undefined;
  const uri = process.env[variable] ?? fromFile();
  if (!uri) throw new Stop(`${variable} is not set`);
  return uri;
}

function readInNewFormat(app: App, bytes: Buffer): NewMatch {
  const raw = BSON.deserialize(bytes);
  const invalid = new app.Game(raw).validateSync();
  if (invalid) throw new Stop(invalid.message);
  return app.toGame(app.Game.hydrate(raw).toObject());
}

function planConversion(app: App, stored: Stored[]) {
  const problems: string[] = [];
  const notes = {
    maxSets: 0,
    deciding: 0,
    zones: 0,
    differentZones: 0,
    emptyPlaces: [] as string[],
  };
  const changes = stored.flatMap(({ id, bytes, match }): Change[] => {
    const report = (problem: string) => problems.push(`${id}: ${problem}`);
    const { isNew, leftovers } = formatOf(match);
    if (leftovers.length > 0) {
      report(
        `is in the ${isNew ? "new" : "old"} format but holds ${leftovers.join(", ")}`,
      );
      return [];
    }
    if (isNew) return [];

    const converted = convertMatch(match);
    if (converted.problems.length > 0) {
      converted.problems.forEach(report);
      return [];
    }
    const to = toBytes(converted.match);
    let after: NewMatch;
    try {
      after = readInNewFormat(app, to);
    } catch (error) {
      report(`the app cannot read it converted: ${describeError(error)}`);
      return [];
    }
    [
      ...unlistedRallies(app, after),
      ...differences(oldFigures(match), newFigures(app, after)),
    ].forEach(report);

    const zones = countZones(app, match, after);
    const emptyPlaces = emptyStartingPlaces(after);
    notes.zones += zones.compared;
    notes.differentZones += zones.different;
    if (converted.isMaxSetsMissing) notes.maxSets += 1;
    if (converted.isDecidingMissing) notes.deciding += 1;
    if (emptyPlaces > 0) notes.emptyPlaces.push(`${id}: ${emptyPlaces} set(s)`);
    return [{ id, from: bytes, to }];
  });
  return { changes, problems, notes };
}

function printNotes({
  maxSets,
  deciding,
  zones,
  differentZones,
  emptyPlaces,
}: ReturnType<typeof planConversion>["notes"]) {
  console.log(`  without a number of sets, gets 3               ${maxSets}`);
  console.log(`  without a deciding set target, gets 15         ${deciding}`);
  console.log(
    `  player places that differ from the replay      ${differentZones} of ${zones}`,
  );
  console.log(
    `  with an empty place in a starting lineup       ${emptyPlaces.length}`,
  );
  for (const line of emptyPlaces) console.log(`    ${line}`);
}

function printDeletion({ id, match: { info, teams, sets = [] } }: Stored) {
  const { time } = (info ?? {}) as { time?: { date?: string } };
  const rallies = sets.flatMap(({ entries = [] }) =>
    entries.filter(({ type }) => type === RALLY),
  );
  console.log("\nMatch to delete:");
  console.log(`  id       ${id}`);
  console.log(
    `  teams    ${teams?.home?.name ?? "--"} / ${teams?.away?.name ?? "--"}`,
  );
  console.log(`  date     ${time?.date ?? "--"}`);
  console.log(`  sets     ${sets.length}`);
  console.log(`  rallies  ${rallies.length}`);
}

async function printReferences(stored: Stored[]) {
  const needles = stored.flatMap(({ id, match }) => [
    Buffer.from(match._id.id),
    Buffer.from(id),
  ]);
  const others = await mongoose.connection
    .db!.listCollections({ type: "collection" }, { nameOnly: true })
    .toArray();
  const found: string[] = [];
  for (const { name } of others) {
    if (name === MATCHES || name.startsWith("system.")) continue;
    let count = 0;
    const documents = mongoose.connection
      .db!.collection(name)
      .find({}, { raw: true });
    for await (const document of documents) {
      const bytes = Buffer.from(document as unknown as Buffer);
      if (needles.some((needle) => bytes.includes(needle))) count += 1;
    }
    if (count > 0) found.push(`${name} (${count})`);
  }
  console.log(
    `\nOther collections that refer to a match: ${found.join(", ") || "none"}`,
  );
}

async function write(before: Stored[], changes: Change[]) {
  const session = await mongoose.connection.getClient().startSession();
  try {
    await session.withTransaction(
      async () => {
        const now = await readStored(session);
        const isUnchanged =
          now.length === before.length &&
          now.every(({ bytes }, i) => bytes.equals(before[i]!.bytes));
        if (!isUnchanged)
          throw new Stop(
            "A match changed while this ran. Nothing was written. Run it again.",
          );
        for (const { id, from, to } of changes) {
          const _id = new BSON.ObjectId(id);
          if (!to) await collection().deleteOne({ _id }, { session });
          else if (!from)
            await collection().insertOne(withStoredTypes(to), { session });
          else
            await collection().replaceOne({ _id }, withStoredTypes(to), {
              session,
            });
        }
      },
      {
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
      },
    );
  } finally {
    await session.endSession();
  }
}

const storedResults = (match: NewMatch, derived: Figures): Figures => ({
  result: resultOf(match.result),
  sets: derived.sets.map((set, i) => ({
    ...set,
    result: resultOf(match.sets[i]!.result),
  })),
});

async function readThroughApp(app: App) {
  const repository = new app.GameRepositoryImpl();
  const stored = await readStored();
  const old = stored.filter(({ match }) => !formatOf(match).isNew);
  if (old.length > 0)
    throw new Stop(`${plural(old.length)} still in the old format`);

  const problems: string[] = [];
  const lastScores = new Map<string, unknown>();
  for (const { id } of stored) {
    const match = (await repository.findById(id))!;
    const derived = newFigures(app, match);
    const scores = derived.sets.map((set, i) =>
      match.sets[i]!.entries.some(({ type }) => type === RALLY)
        ? set["running score"].at(-1)!
        : null,
    );
    lastScores.set(
      id,
      JSON.stringify([
        derived.result,
        scores.map((score) => [score?.home, score?.away]),
      ]),
    );
    for (const problem of [
      ...unlistedRallies(app, match),
      ...differences(storedResults(match, derived), derived),
    ])
      problems.push(`${id}: ${problem}`);
  }

  let listed = 0;
  for (const teamId of new Set(
    stored.map(({ match }) => String(match.teamId)),
  )) {
    let lastId: string | undefined;
    for (let hasMore = true; hasMore;) {
      const page = await repository.findGameSummaries(teamId, {
        lastId,
        limit: PAGE,
      });
      for (const { id, result, teams } of page.data) {
        listed += 1;
        const shown = JSON.stringify([
          resultOf(result),
          teams.home.scores.map((home, i) => [home, teams.away.scores[i]]),
        ]);
        if (shown !== lastScores.get(id))
          problems.push(`${id}: the match list shows another score or result`);
      }
      ({ hasMore, lastId } = page);
    }
  }
  if (listed !== stored.length)
    problems.push(`the match list shows ${listed} of ${plural(stored.length)}`);
  return { count: stored.length, problems };
}

function stopOn(problems: string[], conclusion: string) {
  if (problems.length === 0) return;
  console.error("\nProblems:");
  for (const problem of problems) console.error(`  ! ${problem}`);
  throw new Stop(conclusion);
}

async function checkThroughApp(app: App, advice: string) {
  const { count, problems } = await readThroughApp(app);
  stopOn(problems, advice);
  console.log(`\nThe app reads all ${plural(count)}.`);
}

async function convert(app: App, database: string, options: Options) {
  const { apply, backup, delete: deletedId } = options;
  const stored = await readStored();
  const deleted = stored.find(({ id }) => id === deletedId);
  if (deletedId && !deleted) throw new Stop(`No match has the id ${deletedId}`);

  const { changes, problems, notes } = planConversion(
    app,
    stored.filter((match) => match !== deleted),
  );
  const planned = [
    ...changes,
    ...(deleted ? [{ id: deleted.id, from: deleted.bytes }] : []),
  ];
  console.log(`${plural(stored.length)} read`);
  console.log(
    `  to convert                                     ${changes.length}`,
  );
  printNotes(notes);
  if (deleted) printDeletion(deleted);
  await printReferences(stored);
  stopOn(problems, "Nothing was written.");

  if (planned.length === 0) {
    await checkThroughApp(app, "The stored matches need a look.");
    console.log("Nothing to convert.");
    return;
  }
  if (!apply) {
    console.log("\nReport only. Nothing was written.");
    return;
  }
  await writeBackup(backup!, {
    database,
    matches: stored.map(({ bytes }) => bytes),
  });
  console.log(`\nBackup of ${plural(stored.length)}: ${backup}`);
  await write(stored, planned);
  console.log(
    `Converted ${plural(changes.length)}, deleted ${plural(deleted ? 1 : 0)}.`,
  );
  await checkThroughApp(
    app,
    "The matches are converted, but not all of them read back as expected. Restore the backup.",
  );
}

async function restore(file: string, database: string, apply?: string) {
  const backup = await readBackup(file);
  if (backup.database !== database)
    throw new Stop(
      `The backup is of ${backup.database}, but this is ${database}`,
    );
  const stored = await readStored();
  const current = new Map(stored.map(({ id, bytes }) => [id, bytes]));
  const wanted = new Map(
    backup.matches.map(toStored).map((match) => [match.id, match]),
  );
  const problems = [
    ...stored
      .filter(({ id }) => !wanted.has(id))
      .map(({ id }) => `${id}: is not in the backup`),
    ...[...wanted.values()].flatMap(({ id, bytes, match }) => {
      const now = current.get(id);
      return !now || now.equals(bytes) || now.equals(convertedBytes(match))
        ? []
        : [`${id}: changed after the conversion`];
    }),
  ];
  const changes = [...wanted.values()].flatMap(({ id, bytes }): Change[] =>
    current.get(id)?.equals(bytes)
      ? []
      : [{ id, from: current.get(id), to: bytes }],
  );
  console.log(`${plural(wanted.size)} in the backup`);
  console.log(`  to restore  ${changes.length}`);
  stopOn(problems, "Nothing was written.");
  if (!apply) {
    console.log("\nReport only. Nothing was written.");
    return;
  }
  await write(stored, changes);
  const isRestored = (await readStored()).every(({ id, bytes }) =>
    wanted.get(id)?.bytes.equals(bytes),
  );
  if (!isRestored) throw new Stop("The matches differ from the backup.");
  console.log(`\nRestored ${plural(changes.length)}.`);
}

function readArguments() {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        apply: { type: "string" },
        backup: { type: "string" },
        delete: { type: "string" },
        restore: { type: "string" },
      },
    });
    const [variable, ...rest] = positionals;
    const isRestore = values.restore !== undefined;
    const isValid =
      variable &&
      rest.length === 0 &&
      (isRestore
        ? values.backup === undefined && values.delete === undefined
        : (values.apply === undefined) === (values.backup === undefined));
    if (isValid) return { variable, options: values };
  } catch {
    throw new Stop(USAGE);
  }
  throw new Stop(USAGE);
}

async function main() {
  const { variable, options } = readArguments();
  const uri = connectionString(variable);
  delete process.env.MONGODB_URI;
  mongoose.set({ autoCreate: false, autoIndex: false });
  await mongoose.connect(uri, {
    appName: "rally-actions-migration",
    autoCreate: false,
    autoIndex: false,
  });
  const database = mongoose.connection.db!.databaseName;
  console.log(`Database ${database}, from ${variable}`);
  if (options.apply !== undefined && options.apply !== database)
    throw new Stop(
      `--apply names ${options.apply}, but this is ${database}. Nothing was written.`,
    );
  if (options.restore) await restore(options.restore, database, options.apply);
  else await convert(await loadApp(), database, options);
}

try {
  await main();
} catch (error) {
  console.error(`\n${describeError(error)}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
