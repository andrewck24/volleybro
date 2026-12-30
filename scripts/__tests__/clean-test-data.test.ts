import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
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
