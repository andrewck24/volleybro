import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { MongoClient } from "mongodb";
import { z } from "zod";
import { authModels } from "../src/infrastructure/auth/auth-models.ts";

const testAccountInput = z.object({
  uri: z.url().refine((value) => {
    const url = new URL(value);
    return (
      (url.protocol === "mongodb:" || url.protocol === "mongodb+srv:") &&
      url.pathname === "/test"
    );
  }),
  email: z.email(),
});

const promptPassword = async () => {
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Error("An interactive owner terminal is required.");

  const quiet = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    },
  });
  const input = createInterface({
    input: process.stdin,
    output: quiet,
    terminal: true,
  });
  try {
    process.stdout.write(
      "New test-account password (hidden, at least 16 characters): ",
    );
    const password = await input.question("");
    process.stdout.write("\nConfirm password (hidden): ");
    const confirmation = await input.question("");
    process.stdout.write("\n");
    if (
      password !== confirmation ||
      password.length < 16 ||
      password.length > 128
    )
      throw new Error("Password confirmation or length is invalid.");
    return password;
  } finally {
    input.close();
  }
};

export const provisionTestAccount = async (
  client: MongoClient,
  email: string,
  getPassword: () => Promise<string>,
) => {
  const db = client.db();
  if (db.databaseName !== "test")
    throw new Error("Refusing any database other than test.");
  if (await db.collection("users").countDocuments({ email }))
    throw new Error("Account already exists; no changes made.");
  if (
    await db.collection("players").countDocuments({
      status: "INVITED",
      $or: [{ email }, { inviteeEmail: email }],
    })
  )
    throw new Error("Use a new dedicated email with no existing invitations.");

  const password = await getPassword();
  const auth = betterAuth({
    ...authModels,
    baseURL: "http://localhost:3000",
    secret: randomBytes(32).toString("hex"),
    database: mongodbAdapter(db, { client }),
    emailAndPassword: { enabled: true, autoSignIn: false },
    logger: { disabled: true },
  });
  const result = await auth.api.signUpEmail({
    body: {
      email,
      name: "VolleyBro test recorder",
      password,
    },
  });
  const created = await db
    .collection("users")
    .findOne({ email }, { projection: { _id: 1 } });
  if (
    !created ||
    String(created._id) !== result.user.id ||
    !(await db.collection("accounts").countDocuments({
      userId: created._id,
      providerId: "credential",
    }))
  )
    throw new Error("Credential account creation was not confirmed.");
};

const main = async () => {
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Error("An interactive owner terminal is required.");
  const config = testAccountInput.safeParse({
    uri: process.env.MONGODB_URI,
    email: process.env.TEST_SITE_USER_EMAIL?.trim().toLowerCase(),
  });
  if (!config.success)
    throw new Error(
      "Set a test-database URI and a dedicated test email in the owner environment.",
    );

  const client = new MongoClient(config.data.uri, {
    appName: "provision-test-account",
  });
  try {
    await client.connect();
    await provisionTestAccount(client, config.data.email, promptPassword);
    console.log("Dedicated test account created. No session delivered.");
  } finally {
    await client.close();
  }
};

if (import.meta.main)
  try {
    await main();
  } catch {
    console.error(
      "Test account was not provisioned. Check the dedicated account, test database and interactive terminal.",
    );
    process.exitCode = 1;
  }
