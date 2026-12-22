#!/usr/bin/env node
import { build } from "esbuild";
import { MongoClient, type Document, type ObjectId } from "mongodb";
import path from "node:path";

const APPLY = process.argv.includes("--apply");
const ROOT = path.resolve(import.meta.dirname, "../..");
const REGULAR_TARGET = 25;
const DEFAULT_SET_COUNT = 3;
const DEFAULT_DECIDING_POINTS = 15;

type Result = boolean | null;

type StoredSet = {
  win?: Result;
  targetScore?: number | null;
  ver?: number;
  entries?: unknown[];
};

type StoredGame = {
  _id: ObjectId;
  win?: Result;
  info?: {
    scoring?: {
      setCount?: number;
      targetScore?: number | null;
      decidingSetPoints?: number;
    };
  };
  sets?: StoredSet[];
};

type DeriveGameResults = (game: {
  info: { scoring: { setCount: number } };
  sets: StoredSet[];
}) => { sets: Result[]; win: Result };

async function loadDeriveGameResults(): Promise<DeriveGameResults> {
  const { outputFiles } = await build({
    absWorkingDir: ROOT,
    entryPoints: ["src/entities/game.ts"],
    bundle: true,
    format: "esm",
    platform: "node",
    write: false,
  });
  const source = Buffer.from(outputFiles[0]!.contents).toString("base64");
  const entity = await import(`data:text/javascript;base64,${source}`);
  return entity.deriveGameResults;
}

function planGame(game: StoredGame, deriveGameResults: DeriveGameResults) {
  const { _id, info, sets = [] } = game;
  const scoring = info?.scoring;
  const setCount = scoring?.setCount ?? DEFAULT_SET_COUNT;
  const decidingPoints = scoring?.decidingSetPoints ?? DEFAULT_DECIDING_POINTS;
  const targets = sets.map(
    ({ targetScore }, i) =>
      targetScore ?? (i === setCount - 1 ? decidingPoints : REGULAR_TARGET),
  );
  const filledSets = sets.flatMap(({ targetScore }, i) =>
    targetScore == null ? [i] : [],
  );
  const isMatchFilled = scoring?.targetScore == null;

  const results = deriveGameResults({
    info: { scoring: { setCount } },
    sets: sets.map((set, i) => ({ ...set, targetScore: targets[i]! })),
  });
  const changedResults = filledSets
    .filter((i) => results.sets[i] !== (sets[i]!.win ?? null))
    .map((i) => `match ${_id}, set ${i + 1}`);
  if (filledSets.length > 0 && results.win !== (game.win ?? null))
    changedResults.push(`match ${_id}`);

  const filter: Document = {
    _id,
    "info.scoring.setCount": scoring?.setCount ?? null,
    "info.scoring.decidingSetPoints": scoring?.decidingSetPoints ?? null,
  };
  const values: Document = {};
  if (isMatchFilled) {
    filter["info.scoring.targetScore"] = null;
    values["info.scoring.targetScore"] =
      setCount === 1 ? decidingPoints : REGULAR_TARGET;
  }
  for (const i of filledSets) {
    filter[`sets.${i}.targetScore`] = null;
    filter[`sets.${i}.ver`] = sets[i]!.ver ?? null;
    values[`sets.${i}.targetScore`] = targets[i];
  }

  return { filter, values, filledSets, isMatchFilled, changedResults };
}

async function backfill(client: MongoClient): Promise<number> {
  const deriveGameResults = await loadDeriveGameResults();
  const games = client.db().collection<StoredGame>("games");
  const stored = await games
    .find({}, { projection: { win: 1, "info.scoring": 1, sets: 1 } })
    .toArray();
  const plans = stored
    .map((game) => planGame(game, deriveGameResults))
    .filter(({ values }) => Object.keys(values).length > 0);
  const setTotal = plans.reduce(
    (n, { filledSets }) => n + filledSets.length,
    0,
  );
  const matchTotal = plans.filter(({ isMatchFilled }) => isMatchFilled).length;
  const changedResults = plans.flatMap((plan) => plan.changedResults);

  console.log(`${stored.length} match(es) read`);
  console.log(`  set targets to fill       ${setTotal}`);
  console.log(`  match defaults to fill    ${matchTotal}`);
  console.log(`  results that would change ${changedResults.length}`);

  if (changedResults.length > 0) {
    console.error("\nStored results differ from the recorded rallies:");
    for (const line of changedResults) console.error(`  ! ${line}`);
    console.error("Nothing written.");
    return 1;
  }
  if (!APPLY) {
    console.log("\nDry run. Pass --apply to write.");
    return 0;
  }

  let missed = 0;
  for (const { filter, values } of plans) {
    const { matchedCount } = await games.updateOne(filter, { $set: values });
    if (matchedCount === 0) missed += 1;
  }
  if (missed > 0) {
    console.error(
      `\n${missed} match(es) changed during the run. Run it again.`,
    );
    return 1;
  }
  console.log("\nApplied.");
  return 0;
}

const { MIGRATION_MONGODB_URI } = process.env;
if (!MIGRATION_MONGODB_URI) throw new Error("MIGRATION_MONGODB_URI is not set");
const client = new MongoClient(MIGRATION_MONGODB_URI);
try {
  await client.connect();
  process.exitCode = await backfill(client);
} finally {
  await client.close();
}
