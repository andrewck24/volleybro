import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { authModels } from "../../src/infrastructure/auth/auth-models.ts";
import { provisionTestAccount } from "../provision-test-account.ts";

const email = "fixture@example.invalid";
const password = "isolated-fixture-password-only";
const getPassword = async () => password;

test("owner provisioning confines account creation to the disposable test database and rolls back a failed credential write", async () => {
  const server = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const client = new MongoClient(server.getUri("test"));
  const wrongClient = new MongoClient(server.getUri("production"));
  try {
    await client.connect();
    await wrongClient.connect();
    const db = client.db();
    const wrongDb = wrongClient.db();
    const refusePrompt = async () =>
      assert.fail("Password prompt must not run");

    await assert.rejects(
      provisionTestAccount(wrongClient, email, refusePrompt),
      /database other than test/,
    );
    assert.equal(await wrongDb.collection("users").countDocuments(), 0);

    await db.collection("players").insertOne({ email, status: "INVITED" });
    await assert.rejects(
      provisionTestAccount(client, email, refusePrompt),
      /existing invitations/,
    );
    assert.equal(await db.collection("users").countDocuments(), 0);
    await db.collection("players").deleteMany({});

    await db
      .collection("accounts")
      .createIndex({ providerId: 1 }, { unique: true });
    await db.collection("accounts").insertOne({ providerId: "credential" });
    await assert.rejects(provisionTestAccount(client, email, getPassword));
    assert.equal(await db.collection("users").countDocuments({ email }), 0);
    assert.equal(await db.collection("sessions").countDocuments(), 0);
    await db.collection("accounts").deleteMany({});
    await db.collection("accounts").dropIndex("providerId_1");

    await provisionTestAccount(client, email, getPassword);
    assert.equal(await db.collection("users").countDocuments({ email }), 1);
    assert.equal(
      await db
        .collection("accounts")
        .countDocuments({ providerId: "credential" }),
      1,
    );
    assert.equal(await db.collection("sessions").countDocuments(), 0);
    await assert.rejects(
      provisionTestAccount(client, email, refusePrompt),
      /already exists/,
    );

    const auth = betterAuth({
      ...authModels,
      baseURL: "http://localhost:3000",
      secret: randomBytes(32).toString("hex"),
      database: mongodbAdapter(db, { client }),
      emailAndPassword: { enabled: true, disableSignUp: true },
      logger: { disabled: true },
    });
    const signedIn = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-in/email", {
        method: "POST",
        headers: {
          Origin: "http://localhost:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      }),
    );
    assert.equal(signedIn.status, 200);
    assert.equal(await db.collection("sessions").countDocuments(), 1);
  } finally {
    await wrongClient.close();
    await client.close();
    await server.stop();
  }
});
