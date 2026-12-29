import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";

import { Double, MongoClient, ObjectId, type Db } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";

import { loadApp } from "../migrations/rally-actions/app.ts";
import {
  differences,
  newFigures,
  oldFigures,
} from "../migrations/rally-actions/figures.ts";
import type { OldMatch } from "../migrations/rally-actions/old-format.ts";

const SCRIPT = path.resolve(
  import.meta.dirname,
  "../migrations/rally-actions/index.ts",
);
const VARIABLE = "RALLY_ACTIONS_TEST_URI";
const RECORDED_AT = new Date("2026-03-01T10:00:00.000Z");
const teamId = new ObjectId();
const recordedBy = new ObjectId();
const [p1, p2, p3, p4, p5, p6, p7] = Array.from(
  { length: 7 },
  () => new ObjectId(),
) as [ObjectId, ObjectId, ObjectId, ObjectId, ObjectId, ObjectId, ObjectId];
const POSITIONS = ["S", "OH", "MB", "OP", "OH", "MB"];

const SERVING = 1;
const BLOCKING = 2;
const ATTACK = 3;
const RECEPTION = 4;
const DEFENSE = 5;
const SETTING = 6;
const UNFORCED = 7;

type Side = [num: number, type: number, playerId?: ObjectId, zone?: number];

const entry = (seq: number, type: string) => ({
  type,
  id: `entry-${seq}`,
  seq,
  recordedBy,
  recordedAt: RECORDED_AT,
});

const oldSide = (score: number, [num, type, playerId, zone]: Side) => ({
  score,
  type,
  num,
  player: { playerId: playerId ?? null, ...(zone && { zone }) },
});

const oldRally = (
  seq: number,
  [home, away]: [number, number],
  win: boolean,
  ours: Side,
  theirs: Side,
) => ({
  ...entry(seq, "Rally"),
  _id: new ObjectId(),
  win,
  home: oldSide(home, ours),
  away: oldSide(away, theirs),
});

const slot = (playerId: ObjectId | null, position?: string) => ({
  playerId,
  ...(position && { position }),
});

const oldLineup = () => ({
  options: { liberoReplaceMode: 0, liberoReplacePosition: "" },
  starting: [p1, p2, p3, p4, p5, p6].map((id, i) => slot(id, POSITIONS[i])),
  liberos: [],
  substitutes: [slot(p7)],
});

const awayLineup = () => ({ starting: [], liberos: [], substitutes: [] });

const oldEntries = () => [
  oldRally(0, [1, 0], true, [4, ATTACK, p4, 4], [7, DEFENSE]),
  oldRally(1, [1, 1], false, [1, SERVING, p1, 1], [9, UNFORCED]),
  { ...entry(2, "Substitution"), team: 1, players: { in: p7, out: p1 } },
  oldRally(3, [2, 1], true, [9, UNFORCED], [1, SERVING]),
  { ...entry(4, "Timeout"), team: 0 },
  oldRally(5, [3, 1], true, [0, SERVING, p2, 1], [6, RECEPTION]),
  oldRally(6, [3, 2], false, [7, DEFENSE, p5, 4], [4, ATTACK]),
  oldRally(7, [3, 3], false, [6, RECEPTION, p3, 2], [0, SERVING]),
  oldRally(8, [4, 3], true, [12, UNFORCED], [6, RECEPTION]),
  oldRally(9, [5, 3], true, [2, BLOCKING, p5, 2], [5, ATTACK]),
];

const oldMatch = () => ({
  _id: new ObjectId(),
  teamId,
  result: { winner: "home", endedBy: "score" } as object | null,
  info: {
    name: "Friendly",
    scoring: { setCount: 1, targetScore: 5, decidingSetPoints: 5 } as object,
    time: { date: "2026-03-01" },
  },
  teams: {
    home: {
      _id: teamId,
      name: "Falcons",
      players: [p1, p2, p3, p4, p5, p6, p7].map(
        (playerId: ObjectId | null, i) => ({
          playerId,
          name: `Player ${i + 1}`,
          number: i + 1,
          stats: [],
        }),
      ),
      staffs: [],
      stats: [],
      lineup: oldLineup(),
    },
    away: { name: "Owls", players: [], staffs: [], stats: [] },
  },
  sets: [
    {
      _id: new ObjectId(),
      result: { winner: "home", endedBy: "score" } as object | null,
      targetScore: 5,
      startingLineups: { home: oldLineup(), away: awayLineup() },
      lineups: {
        home: {
          ...oldLineup(),
          starting: [
            {
              ...slot(p7, "S"),
              sub: { playerId: p1, entryIndex: { in: 2 } },
            },
            ...oldLineup().starting.slice(1),
          ],
          substitutes: [
            { ...slot(p1), sub: { playerId: p7, entryIndex: { in: 2 } } },
          ],
        },
        away: awayLineup(),
      },
      options: { serve: "home", time: { start: "10:00" } },
      entries: oldEntries() as Record<string, unknown>[],
      ver: 8,
    },
  ],
  createdAt: RECORDED_AT,
  updatedAt: RECORDED_AT,
  __v: 0,
});

type StoredMatch = ReturnType<typeof oldMatch>;

const FIGURES = {
  result: { winner: "home", endedBy: "score" },
  sets: [
    {
      "running score": [
        { home: 1, away: 0 },
        { home: 1, away: 1 },
        { home: 1, away: 1 },
        { home: 2, away: 1 },
        { home: 2, away: 1 },
        { home: 3, away: 1 },
        { home: 3, away: 2 },
        { home: 3, away: 3 },
        { home: 4, away: 3 },
        { home: 5, away: 3 },
      ],
      "points table": {
        home: { attack: 1, block: 1, serve: 1, opponentError: 2, total: 5 },
        away: { attack: 1, block: 0, serve: 1, opponentError: 1, total: 3 },
      },
      result: { winner: "home", endedBy: "score" },
    },
  ],
};

const shownFigures = ({ result, sets }: ReturnType<typeof oldFigures>) => ({
  result,
  sets: sets.map((set) => ({
    "running score": set["running score"],
    "points table": set["points table"],
    result: set.result,
  })),
});

describe("converting stored matches to rally actions", () => {
  let server: MongoMemoryReplSet;
  let client: MongoClient;
  let db: Db;
  let name: string;
  let folder: string;
  let backup: string;

  const matches = () => db.collection<StoredMatch>("games");
  const everything = () => matches().find().sort({ _id: 1 }).toArray();
  const runWith = (env: object, cwd: string, ...args: string[]) =>
    new Promise<{ code: number; output: string }>((resolve) => {
      execFile(
        process.execPath,
        [SCRIPT, ...args],
        { cwd, env: { ...process.env, ...env } },
        (error, stdout, stderr) =>
          resolve({
            code: error ? Number(error.code) : 0,
            output: stdout + stderr,
          }),
      );
    });
  const run = (...args: string[]) =>
    runWith({ [VARIABLE]: server.getUri(name) }, folder, VARIABLE, ...args);
  const convert = (...args: string[]) =>
    run("--apply", name, "--backup", backup, ...args);
  const structure = async () => {
    const names = (await db.listCollections().toArray())
      .map((collection) => collection.name)
      .sort();
    return Promise.all(
      names.map(async (collection) => ({
        collection,
        indexes: await db.collection(collection).indexes(),
      })),
    );
  };
  const failPoint = (options: object) =>
    client
      .db("admin")
      .command({ configureFailPoint: "failCommand", ...options });

  before(async () => {
    server = await MongoMemoryReplSet.create({
      replSet: {
        count: 1,
        args: ["--setParameter", "enableTestCommands=1"],
      },
    });
    client = await new MongoClient(server.getUri()).connect();
  });
  after(async () => {
    await client?.close();
    await server?.stop();
  });
  beforeEach(async () => {
    name = `rally-${randomUUID()}`;
    db = client.db(name);
    folder = await mkdtemp(path.join(tmpdir(), "rally-actions-"));
    backup = path.join(folder, "backup.json");
  });
  afterEach(() => rm(folder, { recursive: true, force: true }));

  it("reports without changing a document, a collection or an index", async () => {
    const complete = oldMatch();
    const partial = oldMatch();
    partial.info.scoring = { targetScore: 5 };
    partial.result = null;
    partial.sets[0]!.startingLineups.home.starting[5] = slot(null, "MB");
    partial.sets[0]!.lineups.home.starting[5] = slot(null, "MB");
    await matches().insertMany([complete, partial]);
    await db.collection("notes").insertOne({ game: complete._id });
    const before = await everything();
    const structureBefore = await structure();

    const { code, output } = await run();

    assert.equal(code, 0, output);
    assert.match(output, new RegExp(`^Database ${name}, from ${VARIABLE}\n`));
    assert.match(output, /2 matches read/);
    assert.match(output, /to convert +2\n/);
    assert.match(output, /number of sets, gets 3 +1\n/);
    assert.match(output, /deciding set target, gets 15 +1\n/);
    assert.match(output, /differ from the replay +2 of 12\n/);
    assert.match(output, /empty place in a starting lineup +1\n/);
    assert.match(output, new RegExp(`${partial._id}: 1 set`));
    assert.match(output, /refer to a match: notes \(1\)/);
    assert.match(output, /Nothing was written/);
    assert.doesNotMatch(output, /mongodb:/);
    assert.deepEqual(await everything(), before);
    assert.deepEqual(await structure(), structureBefore);
  });

  it("stores the actions of both sides and keeps every figure", async () => {
    const old = oldMatch();
    await matches().insertOne(old);

    const { code, output } = await convert();

    assert.equal(code, 0, output);
    const [stored] = await everything();
    const lineup = {
      options: { liberoReplaceMode: 0, liberoReplacePosition: "" },
      starting: [p1, p2, p3, p4, p5, p6].map((gamePlayerId, i) => ({
        gamePlayerId,
        position: POSITIONS[i],
      })),
      liberos: [],
      substitutes: [{ gamePlayerId: p7 }],
    };
    assert.deepEqual(stored, {
      _id: old._id,
      teamId,
      result: { winner: "home", endedBy: "score" },
      info: {
        name: "Friendly",
        time: { date: "2026-03-01" },
        format: { maxSets: 1, targetScore: 5, decidingSetTargetScore: 5 },
      },
      teams: {
        home: {
          _id: teamId,
          name: "Falcons",
          players: [p1, p2, p3, p4, p5, p6, p7].map((id, i) => ({
            id,
            playerId: id,
            name: `Player ${i + 1}`,
            number: i + 1,
          })),
          staffs: [],
          lineup,
        },
        away: { name: "Owls", players: [], staffs: [] },
      },
      sets: [
        {
          _id: old.sets[0]!._id,
          result: { winner: "home", endedBy: "score" },
          targetScore: 5,
          startingLineups: { home: lineup, away: awayLineup() },
          options: { serve: "home", time: { start: "10:00" } },
          entries: [
            {
              ...entry(0, "Rally"),
              home: { action: "attack-point", gamePlayerId: p4 },
              away: { action: "defense-fault" },
            },
            {
              ...entry(1, "Rally"),
              home: { action: "serve-fault", gamePlayerId: p1 },
            },
            {
              ...entry(2, "Substitution"),
              team: "home",
              players: { in: p7, out: p1 },
            },
            { ...entry(3, "Rally"), away: { action: "serve-fault" } },
            { ...entry(4, "Timeout"), team: "away" },
            {
              ...entry(5, "Rally"),
              home: { action: "serve-point", gamePlayerId: p2 },
              away: { action: "reception-fault" },
            },
            {
              ...entry(6, "Rally"),
              home: { action: "defense-fault", gamePlayerId: p5 },
              away: { action: "attack-point" },
            },
            {
              ...entry(7, "Rally"),
              home: { action: "reception-fault", gamePlayerId: p3 },
              away: { action: "serve-point" },
            },
            { ...entry(8, "Rally"), away: { action: "rotation-fault" } },
            {
              ...entry(9, "Rally"),
              home: { action: "block-point", gamePlayerId: p5 },
              away: { action: "attack-fault" },
            },
          ],
          ver: 8,
        },
      ],
      createdAt: RECORDED_AT,
      updatedAt: RECORDED_AT,
      __v: 0,
    });
    const app = await loadApp();
    assert.deepEqual(
      shownFigures(oldFigures(old as unknown as OldMatch)),
      FIGURES,
    );
    assert.deepEqual(
      shownFigures(newFigures(app, app.toGame(stored))),
      FIGURES,
    );
  });

  it("gives every pair of the old table of moves its two actions", async () => {
    const types = [
      ...[SERVING, SERVING, BLOCKING, BLOCKING, ATTACK, ATTACK],
      ...[RECEPTION, DEFENSE, SETTING],
      ...Array<number>(6).fill(UNFORCED),
    ];
    const pairs: [number, number, "home" | "away", string?, string?][] = [
      [0, 6, "home", "serve-point", "reception-fault"],
      [1, 9, "away", "serve-fault"],
      [2, 5, "home", "block-point", "attack-fault"],
      [3, 4, "away", "block-fault", "attack-point"],
      [3, 10, "away", "block-fault"],
      [4, 3, "home", "attack-point", "block-fault"],
      [4, 7, "home", "attack-point", "defense-fault"],
      [5, 2, "away", "attack-fault", "block-point"],
      [5, 11, "away", "attack-fault"],
      [6, 0, "away", "reception-fault", "serve-point"],
      [7, 4, "away", "defense-fault", "attack-point"],
      [7, 13, "away", "defense-fault"],
      [8, 14, "away", "setting-fault"],
      [9, 1, "home", undefined, "serve-fault"],
      [10, 3, "home", undefined, "block-fault"],
      [11, 5, "home", undefined, "attack-fault"],
      [12, 6, "home", undefined, "rotation-fault"],
      [13, 7, "home", undefined, "defense-fault"],
      [14, 8, "home", undefined, "setting-fault"],
    ];
    const match = oldMatch();
    const score = { home: 0, away: 0 };
    match.result = null;
    Object.assign(match.sets[0]!, {
      result: null,
      targetScore: 25,
      lineups: { home: oldLineup(), away: awayLineup() },
      entries: pairs.map(([ours, theirs, winner, home], seq) => {
        score[winner] += 1;
        return oldRally(
          seq,
          [score.home, score.away],
          winner === "home",
          [ours, types[ours]!, home ? p2 : undefined],
          [theirs, types[theirs]!],
        );
      }),
    });
    await matches().insertOne(match);

    const { code, output } = await convert();

    assert.equal(code, 0, output);
    const [stored] = await everything();
    assert.deepEqual(
      stored!.sets[0]!.entries.map(({ home, away }) => ({ home, away })),
      pairs.map(([, , , home, away]) => ({
        home: home && { action: home, gamePlayerId: p2 },
        away: away && { action: away },
      })),
    );
  });

  it("keeps a match without a limit of sets and fills in the settings a match misses", async () => {
    const unfinished = (scoring?: object) => {
      const match = oldMatch();
      match.result = null;
      Object.assign(match.sets[0]!, { result: null, targetScore: 25 });
      if (scoring) match.info.scoring = scoring;
      else delete (match.info as { scoring?: object }).scoring;
      return match;
    };
    await matches().insertMany([
      unfinished({ setCount: null, targetScore: 5, decidingSetPoints: 7 }),
      unfinished({ targetScore: 5 }),
      unfinished(),
    ]);

    const { code, output } = await convert();

    assert.equal(code, 0, output);
    assert.deepEqual(
      (await everything()).map(
        ({ info }) => (info as { format?: object }).format,
      ),
      [
        { maxSets: null, targetScore: 5, decidingSetTargetScore: 7 },
        { maxSets: 3, targetScore: 5, decidingSetTargetScore: 15 },
        { maxSets: 3, decidingSetTargetScore: 15 },
      ],
    );
  });

  it("compares the winner of every rally and the points table", () => {
    const figures = () => oldFigures(oldMatch() as unknown as OldMatch);
    const anotherWinner = figures();
    anotherWinner.sets[0]!.winners[0] = "away";
    const anotherTable = figures();
    anotherTable.sets[0]!["points table"].away.serve = 2;

    assert.deepEqual(differences(figures(), figures()), []);
    assert.deepEqual(differences(figures(), anotherWinner), [
      "set 1: the winners differs",
    ]);
    assert.deepEqual(differences(figures(), anotherTable), [
      "set 1: the points table differs",
    ]);
  });

  it("reports a converted match whose stored result is not the one the app derives", async () => {
    await matches().insertOne(oldMatch());
    assert.equal((await convert()).code, 0);
    await matches().updateOne({}, { $set: { result: null } });
    const [{ _id }] = (await everything()) as [StoredMatch];

    const { code, output } = await run();

    assert.equal(code, 1);
    assert.match(output, new RegExp(`${_id}: the result of the match differs`));
    assert.doesNotMatch(output, /The app reads all/);
  });

  it("does not restore a backup into another database", async () => {
    await matches().insertOne(oldMatch());
    assert.equal((await convert()).code, 0);
    const other = `${name}-other`;

    const { code, output } = await runWith(
      { [VARIABLE]: server.getUri(other) },
      folder,
      ...[VARIABLE, "--restore", backup, "--apply", other],
    );

    assert.equal(code, 1);
    assert.match(
      output,
      new RegExp(`The backup is of ${name}, but this is ${other}`),
    );
    assert.equal(
      await client.db(other).collection("games").countDocuments(),
      0,
    );
  });

  it("changes nothing on a second run and converts a match added in between", async () => {
    await matches().insertOne(oldMatch());
    assert.equal((await convert()).code, 0);
    const converted = await everything();

    const again = await run("--apply", name, "--backup", `${backup}.2`);
    assert.equal(again.code, 0, again.output);
    assert.match(again.output, /to convert +0\n/);
    assert.match(again.output, /Nothing to convert/);
    assert.deepEqual(await everything(), converted);
    assert.equal(existsSync(`${backup}.2`), false);

    const late = oldMatch();
    await matches().insertOne(late);
    assert.equal(
      (await run("--apply", name, "--backup", `${backup}.3`)).code,
      0,
    );
    const [first, second] = await everything();
    assert.deepEqual(first, converted[0]);
    assert.equal("scoring" in second!.info, false);
  });

  const setEntry =
    (index: number, value: object) =>
    ({ sets }: StoredMatch) => {
      sets[0]!.entries[index] = value as Record<string, unknown>;
    };
  const stops: [string, (match: StoredMatch) => void, RegExp][] = [
    [
      "a pair outside the table of moves",
      setEntry(0, oldRally(0, [1, 0], true, [0, SERVING, p4], [9, UNFORCED])),
      /set 1, entry 1: the pair 0\/9 is not in the table of moves/,
    ],
    [
      "an old 我方輪轉失誤",
      setEntry(
        7,
        oldRally(7, [3, 3], false, [6, RECEPTION, p3], [12, UNFORCED]),
      ),
      /set 1, entry 8: 我方輪轉失誤/,
    ],
    [
      "an action of ours without a player",
      setEntry(0, oldRally(0, [1, 0], true, [4, ATTACK], [7, DEFENSE])),
      /set 1, entry 1: the app does not allow this rally/,
    ],
    [
      "a pair with another winner",
      setEntry(0, oldRally(0, [1, 0], false, [4, ATTACK, p4], [7, DEFENSE])),
      /the pair 4\/7 belongs to another winner/,
    ],
    [
      "a running score that differs",
      setEntry(0, oldRally(0, [2, 0], true, [4, ATTACK, p4], [7, DEFENSE])),
      /set 1: the running score differs/,
    ],
    [
      "a current lineup that differs",
      ({ sets }) => {
        sets[0]!.lineups.home.starting[0] = slot(p1, "S") as never;
      },
      /set 1: the current lineup differs/,
    ],
    [
      "a set result that differs",
      ({ sets }) => {
        sets[0]!.result = null;
      },
      /set 1: the result differs/,
    ],
    [
      "a match result that differs",
      (match) => {
        match.result = null;
      },
      /the result of the match differs/,
    ],
    [
      "a match player without an id",
      ({ teams }) => {
        teams.home.players[6]!.playerId = null;
      },
      /match player 7 has no id/,
    ],
    [
      "a player who is not a match player",
      setEntry(
        0,
        oldRally(0, [1, 0], true, [4, ATTACK, recordedBy], [7, DEFENSE]),
      ),
      new RegExp(`player ${recordedBy} is not a match player`),
    ],
    [
      "a match that is half in the new format",
      ({ teams }) => {
        Object.assign(teams.home.players[0]!, { id: p1 });
      },
      /is in the old format but holds match player ids/,
    ],
    [
      "an unknown scoring setting",
      ({ info }) => {
        info.scoring = {
          setCount: 1,
          targetScore: 5,
          decidingSetPoints: 5,
          winBy: 2,
        };
      },
      /the scoring settings hold unknown fields: winBy/,
    ],
    [
      "two match players with one id",
      ({ teams }) => {
        teams.home.players.push({ ...teams.home.players[0]! });
      },
      new RegExp(`two match players have the id ${p1}`),
    ],
    [
      "a side without an action that names a player",
      setEntry(3, oldRally(3, [2, 1], true, [9, UNFORCED, p1], [1, SERVING])),
      /set 1, entry 4: a side without an action names a player/,
    ],
    [
      "a side with an unknown field",
      ({ sets }) => {
        const rally = oldRally(0, [1, 0], true, [4, ATTACK, p4], [7, DEFENSE]);
        Object.assign(rally.away, { note: "tip" });
        sets[0]!.entries[0] = rally;
      },
      /set 1, entry 1: a side holds unknown fields: note/,
    ],
    [
      "another type of move for the winner",
      setEntry(0, oldRally(0, [1, 0], true, [4, BLOCKING, p4], [7, DEFENSE])),
      /set 1, entry 1: the pair 4\/7 belongs to other types of move/,
    ],
    [
      "another type of move for the loser",
      setEntry(0, oldRally(0, [1, 0], true, [4, ATTACK, p4], [7, BLOCKING])),
      /set 1, entry 1: the pair 4\/7 belongs to other types of move/,
    ],
    [
      "a rotation fault that names a player",
      setEntry(
        8,
        oldRally(8, [4, 3], true, [12, UNFORCED, p1], [6, RECEPTION]),
      ),
      /set 1, entry 9: a rotation fault names a player/,
    ],
    [
      "an entry of an unknown team",
      setEntry(4, { ...entry(4, "Timeout"), team: 2 }),
      /set 1, entry 5: its team is 2/,
    ],
    [
      "a substitution of the opponent that misses a player",
      setEntry(4, {
        ...entry(4, "Substitution"),
        team: 0,
        players: { in: recordedBy, out: null },
      }),
      /set 1, entry 5: a substitution misses a player/,
    ],
    [
      "a starting lineup with a player who is not a match player",
      ({ sets }) => {
        const [set] = sets;
        const liberos = [slot(recordedBy)];
        Object.assign(set!.startingLineups.home, { liberos });
        Object.assign(set!.lineups.home, { liberos });
      },
      new RegExp(`set 1, player ${recordedBy} is not a match player`),
    ],
    [
      "a substitution with a player who is not a match player",
      setEntry(4, {
        ...entry(4, "Substitution"),
        team: 1,
        players: { in: recordedBy, out: p2 },
      }),
      new RegExp(`set 1, player ${recordedBy} is not a match player`),
    ],
    [
      "a lineup of the match with a player who is not a match player",
      ({ teams }) => {
        teams.home.lineup.starting[0] = slot(recordedBy, "S");
      },
      new RegExp(`the lineup of the match names ${recordedBy}`),
    ],
    [
      "a match in the new format that holds every old field",
      ({ info }) => {
        Object.assign(info, {
          format: { maxSets: 1, targetScore: 5, decidingSetTargetScore: 5 },
        });
      },
      /is in the new format but holds info\.scoring, stats, the current lineup, a lineup of team players, a rally with move numbers, a numbered side\n/,
    ],
    [
      "a match in the old format that holds an entry of the new one",
      setEntry(4, { ...entry(4, "Timeout"), team: "away" }),
      /is in the old format but holds entries of the new format/,
    ],
    [
      "a set the app could not read once converted",
      ({ sets }) => {
        delete (sets[0] as { targetScore?: number }).targetScore;
      },
      /the app cannot read it converted: .*sets\.0\.targetScore/,
    ],
  ];

  for (const [label, change, message] of stops) {
    it(`stops before any write at ${label}`, async () => {
      const broken = oldMatch();
      change(broken);
      await matches().insertMany([oldMatch(), broken]);
      const before = await everything();

      const { code, output } = await convert();

      assert.equal(code, 1);
      assert.match(output, message);
      assert.match(output, new RegExp(`${broken._id}: `));
      assert.match(output, /Nothing was written/);
      assert.deepEqual(await everything(), before);
      assert.equal(existsSync(backup), false);
    });
  }

  it("writes only with the name of the database and a new backup outside the repository", async () => {
    await matches().insertOne(oldMatch());
    const before = await everything();
    const taken = path.join(folder, "taken.json");
    await writeFile(taken, "kept");
    const inRepository = path.join(
      import.meta.dirname,
      `backup-${randomUUID()}.json`,
    );

    for (const [args, message] of [
      [["--apply", "other", "--backup", backup], /--apply names other/],
      [["--apply", name], /Usage/],
      [["--apply", name, "--backup", taken], /EEXIST/],
      [["--apply", name, "--backup", inRepository], /outside a git repository/],
    ] as [string[], RegExp][]) {
      const { code, output } = await run(...args);
      assert.equal(code, 1);
      assert.match(output, message);
    }

    assert.deepEqual(await everything(), before);
    assert.equal(existsSync(inRepository), false);
    assert.equal(existsSync(backup), false);
  });

  it("deletes only the named match and restores everything from the backup", async () => {
    const kept = oldMatch();
    kept.info.scoring = {
      setCount: 1,
      targetScore: new Double(5),
      decidingSetPoints: 5,
    };
    const broken = oldMatch();
    setEntry(0, oldRally(0, [1, 0], true, [0, SERVING], [9, UNFORCED]))(broken);
    await matches().insertMany([kept, broken]);
    const before = await everything();

    const missing = await convert("--delete", String(new ObjectId()));
    assert.equal(missing.code, 1);
    assert.match(missing.output, /No match has the id/);
    assert.deepEqual(await everything(), before);

    const { code, output } = await convert("--delete", String(broken._id));
    assert.equal(code, 0, output);
    assert.match(output, /teams +Falcons \/ Owls\n/);
    assert.match(output, /date +2026-03-01\n/);
    assert.match(output, /sets +1\n/);
    assert.match(output, /rallies +8\n/);
    assert.deepEqual(
      (await everything()).map(({ _id }) => _id),
      [kept._id],
    );
    assert.equal((await stat(backup)).mode & 0o777, 0o600);

    const converted = await everything();
    const report = await run("--restore", backup);
    assert.equal(report.code, 0, report.output);
    assert.match(report.output, /to restore +2\n/);
    assert.deepEqual(await everything(), converted);

    const refused = await run("--restore", backup, "--apply", "other");
    assert.equal(refused.code, 1);
    assert.deepEqual(await everything(), converted);

    const restored = await run("--restore", backup, "--apply", name);
    assert.equal(restored.code, 0, restored.output);
    assert.deepEqual(await everything(), before);
  });

  it("does not restore over work done after the conversion", async () => {
    const changed = oldMatch();
    await matches().insertOne(changed);
    assert.equal((await convert()).code, 0);
    const added = oldMatch();
    await matches().insertOne(added);
    await matches().updateOne(
      { _id: changed._id },
      { $set: { "info.name": "Final" } },
    );
    const before = await everything();

    const { code, output } = await run("--restore", backup, "--apply", name);

    assert.equal(code, 1);
    assert.match(output, new RegExp(`${changed._id}: changed after`));
    assert.match(output, new RegExp(`${added._id}: is not in the backup`));
    assert.deepEqual(await everything(), before);
  });

  it("writes nothing when it is cut off half way and converts all on the next run", async () => {
    await matches().insertMany([oldMatch(), oldMatch(), oldMatch()]);
    const before = await everything();
    await failPoint({
      mode: { skip: 1 },
      data: {
        failCommands: ["update"],
        errorCode: 8000,
        appName: "rally-actions-migration",
      },
    });

    const cutOff = await convert();
    await failPoint({ mode: "off" });

    assert.equal(cutOff.code, 1);
    assert.deepEqual(await everything(), before);

    const again = await run("--apply", name, "--backup", `${backup}.2`);
    assert.equal(again.code, 0, again.output);
    assert.match(again.output, /Converted 3 matches/);
  });

  it("gives up when a match changes while it runs", async () => {
    const match = oldMatch();
    await matches().insertOne(match);
    const { count } = await failPoint({
      mode: { times: 1 },
      data: {
        failCommands: ["update"],
        blockConnection: true,
        blockTimeMS: 500,
        appName: "rally-actions-migration",
      },
    });

    const running = convert();
    await client.db("admin").command({
      waitForFailPoint: "failCommand",
      timesEntered: count + 1,
      maxTimeMS: 20_000,
    });
    await matches().updateOne(
      { _id: match._id },
      { $set: { "info.name": "Final" } },
    );
    const { code, output } = await running;

    assert.equal(code, 1);
    assert.match(output, /A match changed while this ran/);
    const [stored] = await everything();
    assert.deepEqual(stored, {
      ...match,
      info: { ...match.info, name: "Final" },
    });
  });

  it("takes only the named variable from .env.local and never prints it", async () => {
    await writeFile(
      path.join(folder, ".env.local"),
      `${VARIABLE}="mongodb://recorder:hidden@127.0.0.1:1/other?serverSelectionTimeoutMS=200"\nMONGODB_URI="${server.getUri(name)}"\n`,
    );
    const env = { [VARIABLE]: undefined, MONGODB_URI: undefined };

    const unset = await runWith(env, folder, "ANOTHER_URI");
    assert.equal(unset.code, 1);
    assert.match(unset.output, /ANOTHER_URI is not set/);

    const unreachable = await runWith(env, folder, VARIABLE);
    assert.equal(unreachable.code, 1);
    assert.doesNotMatch(unreachable.output, /recorder|hidden|127\.0\.0\.1/);
  });
});
