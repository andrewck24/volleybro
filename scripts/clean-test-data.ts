#!/usr/bin/env node
import { MongoClient, ObjectId, type ClientSession, type Db } from "mongodb";
import { existsSync, readFileSync } from "node:fs";
import { parseArgs, parseEnv } from "node:util";

class Stop extends Error {}
const usage =
  "Usage: node scripts/clean-test-data.ts [--older-than <days>d] [--delete]";

type Team = { _id: ObjectId; name?: string; updatedAt?: Date };
type Player = {
  teamId: ObjectId;
  userId?: ObjectId;
  status?: string;
  email?: string;
  inviteeEmail?: string;
  updatedAt?: Date;
};
type Game = { teamId: ObjectId; updatedAt?: Date };
type Result = { team: Team; players: Player[]; games: Game[]; reason: string };

async function inspect(
  db: Db,
  team: Team,
  userId: ObjectId,
  cutoff: number,
  session?: ClientSession,
): Promise<Result> {
  const players = await db
    .collection<Player>("players")
    .find({ teamId: team._id }, { session })
    .toArray();
  const games = await db
    .collection<Game>("games")
    .find({ teamId: team._id }, { session })
    .toArray();
  const addresses = players
    .filter((p) => p.status === "INVITED")
    .flatMap((p) => [p.email, p.inviteeEmail])
    .filter((email): email is string => typeof email === "string");
  const invited = await db
    .collection("users")
    .find({ email: { $in: addresses } }, { session })
    .toArray();
  const linked = [
    ...players.flatMap((p) => (p.userId ? [String(p.userId)] : [])),
    ...invited.map((u) => String(u._id)),
  ];
  let reason = "delete";
  if (linked.some((id) => id !== String(userId)))
    reason = "linked to another account";
  else if (!linked.length) reason = "no linked account";
  else if (
    cutoff !== 0 &&
    [team, ...players, ...games].some(
      (item) =>
        !(item.updatedAt instanceof Date) || item.updatedAt.getTime() >= cutoff,
    )
  )
    reason = "recent activity or missing timestamp";
  return { team, players, games, reason };
}

async function main() {
  let values: { delete?: boolean; "older-than"?: string };
  try {
    ({ values } = parseArgs({
      options: {
        delete: { type: "boolean" },
        "older-than": { type: "string" },
      },
    }));
  } catch {
    throw new Stop(usage);
  }
  const age = values["older-than"] ?? "3d";
  if (!/^\d+d$/.test(age) || !Number.isSafeInteger(Number(age.slice(0, -1))))
    throw new Stop(usage);
  const days = Number(age.slice(0, -1));
  const file = existsSync(".env.local")
    ? parseEnv(readFileSync(".env.local", "utf8"))
    : {};
  const uri = process.env.MONGODB_URI ?? file.MONGODB_URI;
  const email = file.TEST_SITE_USER_EMAIL;
  if (!uri) throw new Stop("MONGODB_URI is missing");
  if (!email) throw new Stop("TEST_SITE_USER_EMAIL is missing");
  const client = new MongoClient(uri, { appName: "clean-test-data" });
  try {
    await client.connect();
    const db = client.db();
    if (db.databaseName !== "test")
      throw new Stop("Database must be named test. Nothing was written.");
    const users = await db
      .collection("users")
      .find({ email })
      .limit(2)
      .toArray();
    if (users.length !== 1)
      throw new Stop(
        "Test account must match exactly one user. Nothing was written.",
      );
    const userId = users[0]!._id;
    const cutoff = days === 0 ? 0 : Date.now() - days * 86400000;
    const teams = await db.collection<Team>("teams").find().toArray();
    const results: Result[] = [];
    for (const team of teams)
      results.push(await inspect(db, team, userId, cutoff));
    for (const { team, players, games, reason } of results)
      console.log(
        `${team.name && !/@|mongodb/i.test(team.name) && !team.name.includes(email) ? team.name : "(redacted)"} [${team._id}]: ${players.length} players, ${games.length} matches — ${reason}`,
      );
    if (!values.delete) {
      console.log("Report only. Nothing was written.");
      return;
    }
    console.log(
      "Before deleting, stop UI tests and wait for all writes to finish.",
    );
    for (const result of results.filter((r) => r.reason === "delete")) {
      const session = client.startSession();
      try {
        await session.withTransaction(
          async () => {
            const team = await db
              .collection<Team>("teams")
              .findOne({ _id: result.team._id }, { session });
            if (!team)
              throw new Stop("A listed team changed. Stop and run again.");
            const current = await inspect(db, team, userId, cutoff, session);
            if (
              current.reason !== "delete" ||
              current.players.length !== result.players.length ||
              current.games.length !== result.games.length
            )
              throw new Stop("A listed team changed. Stop and run again.");
            await db
              .collection("games")
              .deleteMany({ teamId: team._id }, { session });
            await db
              .collection("players")
              .deleteMany({ teamId: team._id }, { session });
            await db
              .collection("teams")
              .deleteOne({ _id: team._id }, { session });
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
    console.log("Deletion complete.");
  } finally {
    await client.close();
  }
}

try {
  await main();
} catch (error) {
  console.error(
    error instanceof Stop
      ? error.message
      : "Cleanup failed. No error details are shown.",
  );
  process.exitCode = 1;
}
