import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { MongoClient, ObjectId } from "mongodb";
import mongoose from "mongoose";
import { withFailPoint } from "../../test/integration/support/failpoint.ts";
import { MongoMemoryReplSet } from "mongodb-memory-server";

const exec = promisify(execFile);
const script = path.resolve("scripts/clean-test-data.ts");
const email = "test@example.invalid";

test("cleanup protects account boundaries, age, dry runs and interrupted transactions", async () => {
  const server = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    instanceOpts: [{ args: ["--setParameter", "enableTestCommands=1"] }],
  });
  const directory = await mkdtemp(path.join(tmpdir(), "cleanup-test-"));
  const client = new MongoClient(server.getUri());
  try {
    await client.connect();
    await mongoose.connect(server.getUri("test"), {
      appName: "clean-test-data",
    });
    const db = client.db("test");
    const testId = new ObjectId();
    const otherId = new ObjectId();
    const ids = Array.from({ length: 6 }, () => new ObjectId());
    const old = new Date("2020-01-01");
    const recent = new Date();
    await db.collection("users").insertMany([
      { _id: testId, email },
      { _id: otherId, email: "other@example.invalid" },
    ]);
    await db.collection("teams").insertMany(
      ids.map((_id, i) => ({
        _id,
        name: [
          "eligible",
          "shared",
          "invited",
          email,
          "recent",
          "other@example.invalid",
        ][i],
        updatedAt: i === 4 ? recent : old,
      })),
    );
    await db.collection("players").insertMany([
      { teamId: ids[0], userId: testId, updatedAt: old },
      { teamId: ids[1], userId: testId, updatedAt: old },
      { teamId: ids[1], userId: otherId, updatedAt: old },
      { teamId: ids[2], userId: testId, updatedAt: old },
      {
        teamId: ids[2],
        status: "INVITED",
        inviteeEmail: "other@example.invalid",
        updatedAt: old,
      },
      { teamId: ids[3], updatedAt: old },
      { teamId: ids[4], userId: testId, updatedAt: old },
      { teamId: ids[5], userId: testId, updatedAt: old },
    ]);
    await db.collection("games").insertMany([
      { teamId: ids[0], updatedAt: old },
      { teamId: ids[5], updatedAt: old },
    ]);
    const run = async (uri: string, args: string[] = [], account = email) => {
      await writeFile(
        path.join(directory, ".env.local"),
        `TEST_SITE_USER_EMAIL=${account}\n`,
      );
      return exec(process.execPath, [script, ...args], {
        cwd: directory,
        env: {
          PATH: process.env.PATH,
          MONGODB_URI: uri,
          TEST_SITE_USER_EMAIL: "other@example.invalid",
        },
      });
    };
    const uri = server.getUri("test");
    const before = await Promise.all(
      ["teams", "players", "games", "users"].map((name) =>
        db.collection(name).find().toArray(),
      ),
    );
    const report = await run(uri);
    assert.doesNotMatch(
      report.stdout,
      /test@example\.invalid|other@example\.invalid/,
    );
    assert.match(report.stdout, /eligible.*1 players, 1 matches.*delete/);
    assert.match(report.stdout, /shared.*linked to another account/);
    assert.match(report.stdout, /invited.*linked to another account/);
    assert.match(report.stdout, /\(redacted\).*no linked account/);
    assert.match(report.stdout, /recent.*recent activity/);
    assert.deepEqual(
      await Promise.all(
        ["teams", "players", "games", "users"].map((name) =>
          db.collection(name).find().toArray(),
        ),
      ),
      before,
    );
    const other = client.db("other");
    for (const [index, name] of [
      "teams",
      "players",
      "games",
      "users",
    ].entries()) {
      await other.collection(name).insertMany(before[index]!);
    }
    await assert.rejects(run(server.getUri("other"), ["--delete"]));
    assert.deepEqual(
      await Promise.all(
        ["teams", "players", "games", "users"].map((name) =>
          other.collection(name).find().toArray(),
        ),
      ),
      before,
    );
    await assert.rejects(run(uri, ["--delete"], "missing@example.invalid"));
    await assert.rejects(run(uri, ["--delete"], ""));
    assert.deepEqual(
      await Promise.all(
        ["teams", "players", "games", "users"].map((name) =>
          db.collection(name).find().toArray(),
        ),
      ),
      before,
    );
    await withFailPoint(
      { skip: 4 },
      { failCommands: ["delete"], errorCode: 2 },
      async () => {
        await assert.rejects(run(uri, ["--delete"]));
      },
    );
    assert.equal(
      await db.collection("teams").countDocuments({ _id: ids[0] }),
      0,
    );
    assert.equal(
      await db.collection("players").countDocuments({ teamId: ids[0] }),
      0,
    );
    assert.equal(
      await db.collection("games").countDocuments({ teamId: ids[0] }),
      0,
    );
    assert.equal(
      await db.collection("teams").countDocuments({ _id: ids[5] }),
      1,
    );
    assert.equal(
      await db.collection("players").countDocuments({ teamId: ids[5] }),
      1,
    );
    assert.equal(
      await db.collection("games").countDocuments({ teamId: ids[5] }),
      1,
    );
    await withFailPoint(
      { times: 1 },
      {
        failCommands: ["delete"],
        errorCode: 112,
        errorLabels: ["TransientTransactionError"],
      },
      () => run(uri, ["--delete"]),
    );
    assert.deepEqual(
      (await db.collection("teams").find().toArray()).map((t) => t.name),
      ["shared", "invited", email, "recent"],
    );
    assert.equal(
      await db.collection("teams").countDocuments({ _id: ids[5] }),
      0,
    );
    assert.equal(
      await db.collection("games").countDocuments({ teamId: ids[0] }),
      0,
    );
    assert.equal(
      await db.collection("players").countDocuments({ teamId: ids[0] }),
      0,
    );
    await run(uri, ["--delete", "--older-than", "0d"]);
    assert.equal(
      await db.collection("teams").countDocuments({ _id: ids[4] }),
      0,
    );
    assert.equal(await db.collection("users").countDocuments(), 2);
  } finally {
    await mongoose.disconnect();
    await client.close();
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  }
});

test("cleanup preserves all unrelated data and checks every eligibility input", async () => {
  const server = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    instanceOpts: [{ args: ["--setParameter", "enableTestCommands=1"] }],
  });
  const directory = await mkdtemp(path.join(tmpdir(), "cleanup-eligibility-"));
  const client = new MongoClient(server.getUri());
  try {
    await client.connect();
    const db = client.db("test");
    const uri = server.getUri("test");
    await writeFile(
      path.join(directory, ".env.local"),
      `TEST_SITE_USER_EMAIL=${email}\n`,
    );
    const run = (args: string[] = []) =>
      exec(process.execPath, [script, ...args], {
        cwd: directory,
        env: { PATH: process.env.PATH, MONGODB_URI: uri },
      });
    const testId = new ObjectId();
    const otherId = new ObjectId();
    const now = Date.now();
    const old = new Date(now - 10 * 86400000);
    const twoDays = new Date(now - 2 * 86400000);
    const teamNames = [
      "invited email",
      "invited alternate",
      "invited test",
      "unknown invite",
      "recent player",
      "recent match",
      "two days",
      "old test",
    ];
    const ids = teamNames.map(() => new ObjectId());
    await db.collection("users").insertMany([
      { _id: testId, email },
      { _id: otherId, email: "other@example.invalid" },
    ]);
    await db
      .collection("accounts")
      .insertOne({ userId: otherId, token: "account-fixture" });
    await db
      .collection("sessions")
      .insertOne({ userId: testId, token: "session-fixture" });
    await db.collection("teams").insertMany(
      ids.map((_id, index) => ({
        _id,
        name: teamNames[index],
        updatedAt: index === 6 ? twoDays : old,
      })),
    );
    await db.collection("players").insertMany([
      { teamId: ids[0], userId: testId, updatedAt: old },
      {
        teamId: ids[0],
        status: "INVITED",
        email: "other@example.invalid",
        updatedAt: old,
      },
      { teamId: ids[1], userId: testId, updatedAt: old },
      {
        teamId: ids[1],
        status: "INVITED",
        inviteeEmail: "other@example.invalid",
        updatedAt: old,
      },
      { teamId: ids[2], status: "INVITED", email, updatedAt: old },
      {
        teamId: ids[3],
        status: "INVITED",
        email: "unknown@example.invalid",
        updatedAt: old,
      },
      { teamId: ids[4], userId: testId, updatedAt: twoDays },
      { teamId: ids[5], userId: testId, updatedAt: old },
      { teamId: ids[6], userId: testId, updatedAt: old },
      { teamId: ids[7], userId: testId, updatedAt: old },
    ]);
    await db.collection("games").insertMany([
      { teamId: ids[0], updatedAt: old },
      { teamId: ids[5], updatedAt: twoDays },
      { teamId: ids[7], updatedAt: old },
    ]);
    const names = [
      "teams",
      "players",
      "games",
      "users",
      "accounts",
      "sessions",
    ];
    const snapshot = () =>
      Promise.all(
        names.map((name) =>
          db.collection(name).find().sort({ _id: 1 }).toArray(),
        ),
      );
    const before = await snapshot();
    const report = await run();
    assert.doesNotMatch(
      report.stdout + report.stderr,
      /mongodb(?:\+srv)?:\/\//i,
    );
    assert.match(report.stdout, /invited email.*linked to another account/);
    assert.match(report.stdout, /invited alternate.*linked to another account/);
    assert.match(report.stdout, /invited test.*delete/);
    assert.match(report.stdout, /unknown invite.*no linked account/);
    assert.match(report.stdout, /recent player.*recent activity/);
    assert.match(report.stdout, /recent match.*recent activity/);
    assert.match(report.stdout, /two days.*recent activity/);
    assert.match(report.stdout, /old test.*delete/);
    const oneDay = await run(["--older-than", "1d"]);
    assert.match(oneDay.stdout, /recent player.*delete/);
    assert.match(oneDay.stdout, /recent match.*delete/);
    assert.match(oneDay.stdout, /two days.*delete/);
    await assert.rejects(run(["--older-than", "invalid", "--delete"]));
    await db.collection("users").insertOne({ email });
    await assert.rejects(run(["--delete"]), (error: unknown) => {
      const output = error as { stdout: string; stderr: string };
      assert.match(output.stderr, /exactly one user/);
      assert.doesNotMatch(
        output.stdout + output.stderr,
        /mongodb(?:\+srv)?:\/\//i,
      );
      return true;
    });
    await db.collection("users").deleteOne({ email, _id: { $ne: testId } });
    assert.deepEqual(await snapshot(), before);
    const deleted = new Set([String(ids[2]), String(ids[7])]);
    const completed = await run(["--delete"]);
    assert.doesNotMatch(
      completed.stdout + completed.stderr,
      /mongodb(?:\+srv)?:\/\//i,
    );
    const after = await snapshot();
    assert.deepEqual(
      after[0],
      before[0]!.filter((team) => !deleted.has(String(team._id))),
    );
    assert.deepEqual(
      after[1],
      before[1]!.filter((player) => !deleted.has(String(player.teamId))),
    );
    assert.deepEqual(
      after[2],
      before[2]!.filter((game) => !deleted.has(String(game.teamId))),
    );
    assert.deepEqual(after.slice(3), before.slice(3));
  } finally {
    await client.close();
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  }
});

test("cleanup rechecks a team after its report and refuses changed ownership", async () => {
  const server = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    instanceOpts: [{ args: ["--setParameter", "enableTestCommands=1"] }],
  });
  const directory = await mkdtemp(path.join(tmpdir(), "cleanup-recheck-"));
  const client = new MongoClient(server.getUri());
  try {
    await client.connect();
    await mongoose.connect(server.getUri("test"), {
      appName: "clean-test-data",
    });
    const db = client.db("test");
    const uri = server.getUri("test");
    const testId = new ObjectId();
    const otherId = new ObjectId();
    const teamId = new ObjectId();
    const old = new Date("2020-01-01");
    await db.collection("users").insertMany([
      { _id: testId, email },
      { _id: otherId, email: "other@example.invalid" },
    ]);
    await db
      .collection("teams")
      .insertOne({ _id: teamId, name: "changing", updatedAt: old });
    await db
      .collection("players")
      .insertOne({ teamId, userId: testId, updatedAt: old });
    await db.collection("games").insertOne({ teamId, updatedAt: old });
    await writeFile(
      path.join(directory, ".env.local"),
      `TEST_SITE_USER_EMAIL=${email}\n`,
    );
    const blockingFind = {
      failCommands: ["find"],
      blockConnection: true,
      blockTimeMS: 2000,
    } as unknown as { failCommands: string[]; errorCode: number };
    await withFailPoint({ skip: 5 }, blockingFind, async () => {
      const child = spawn(process.execPath, [script, "--delete"], {
        cwd: directory,
        env: { PATH: process.env.PATH, MONGODB_URI: uri },
      });
      let stdout = "";
      let stderr = "";
      child.stderr.on("data", (chunk) => {
        stderr += chunk;
      });
      const exited = new Promise<number | null>((resolve, reject) => {
        child.on("error", reject);
        child.on("close", resolve);
      });
      await new Promise<void>((resolve, reject) => {
        child.stdout.on("data", (chunk) => {
          stdout += chunk;
          if (stdout.includes("changing [")) resolve();
        });
        child.on("error", reject);
        child.on("close", () =>
          reject(new Error("Cleanup exited before its report")),
        );
      });
      await db
        .collection("players")
        .updateOne({ teamId }, { $set: { userId: otherId } });
      assert.equal(await exited, 1);
      assert.match(stderr, /listed team changed/);
      assert.doesNotMatch(stdout + stderr, /mongodb(?:\+srv)?:\/\//i);
    });
    assert.equal(
      await db.collection("teams").countDocuments({ _id: teamId }),
      1,
    );
    assert.equal(
      await db
        .collection("players")
        .countDocuments({ teamId, userId: otherId }),
      1,
    );
    assert.equal(await db.collection("games").countDocuments({ teamId }), 1);
  } finally {
    await mongoose.disconnect();
    await client.close();
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  }
});
