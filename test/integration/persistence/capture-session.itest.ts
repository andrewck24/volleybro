import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import mongoose from "mongoose";

import { extendCaptureSession } from "../../../scripts/capture/session";

const NOW = new Date("2026-01-01T00:00:00Z");
const VALID = new Date("2026-01-02T00:00:00Z");
const EXPIRED = new Date("2025-12-31T00:00:00Z");
const TARGET = {
  token: "fixture/target",
  expiresAt: VALID,
  updatedAt: EXPIRED,
  userId: "fixture-user",
};
const OTHER = { ...TARGET, token: "fixture/other" };

type Db = ReturnType<ReturnType<typeof mongoose.connection.getClient>["db"]>;

let database: Db;
let otherDatabase: Db;
let testUri: URL;
let directory: string;

beforeAll(() => {
  const client = mongoose.connection.getClient();
  database = client.db("test");
  otherDatabase = client.db("capture-other");
  testUri = new URL(process.env.INTEGRATION_MONGODB_URI!);
  testUri.pathname = "/test";
  directory = mkdtempSync(join(tmpdir(), "volleybro-capture-test-"));
});

afterEach(async () => {
  await database.collection("sessions").deleteMany({});
  await otherDatabase.collection("sessions").deleteMany({});
});

afterAll(() => rmSync(directory, { recursive: true, force: true }));

function saveSession(token: string): string {
  const path = join(directory, "storage.json");
  writeFileSync(
    path,
    JSON.stringify({
      cookies: [
        { name: "unrelated", value: "unrelated" },
        {
          name: "better-auth.session_token",
          value: encodeURIComponent(`${token}.fixture-signature`),
        },
      ],
    }),
  );
  return path;
}

function readSessions(db: Db) {
  return db
    .collection("sessions")
    .find({}, { projection: { _id: 0 } })
    .sort({ token: 1 })
    .toArray();
}

it("extends only the two dates on the matching live session", async () => {
  await database
    .collection("sessions")
    .insertMany([{ ...TARGET }, { ...OTHER }]);

  await extendCaptureSession(testUri.href, saveSession(TARGET.token), NOW);

  expect(await readSessions(database)).toEqual([
    OTHER,
    { ...TARGET, expiresAt: new Date("2027-01-01T00:00:00Z"), updatedAt: NOW },
  ]);
});

it.each([EXPIRED, NOW, null])(
  "leaves expired or missing sessions alone (%s)",
  async (expiresAt) => {
    const sessions = expiresAt ? [OTHER, { ...TARGET, expiresAt }] : [OTHER];
    await database
      .collection("sessions")
      .insertMany(sessions.map((session) => ({ ...session })));

    await expect(
      extendCaptureSession(testUri.href, saveSession(TARGET.token), NOW),
    ).rejects.toThrow("Log in again and save a new storage state.");
    expect(await readSessions(database)).toEqual(sessions);
  },
);

it("refuses to write to any other database", async () => {
  const uri = new URL(testUri);
  uri.pathname = "/capture-other";
  await otherDatabase.collection("sessions").insertOne({ ...TARGET });

  await expect(
    extendCaptureSession(uri.href, saveSession(TARGET.token), NOW),
  ).rejects.toThrow(
    "Session extension requires MONGODB_URI to select the test database.",
  );
  expect(await readSessions(otherDatabase)).toEqual([TARGET]);
  expect(await readSessions(database)).toEqual([]);
});
