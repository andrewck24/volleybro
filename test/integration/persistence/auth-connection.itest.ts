import { createHmac, randomUUID } from "node:crypto";
import { once } from "node:events";
import { connect, createServer } from "node:net";
import { setTimeout } from "node:timers/promises";

import mongoose from "mongoose";
import { NextRequest } from "next/server";

vi.unmock("@/infrastructure/auth/auth");

it("skips MongoDB for an anonymous page and recovers an existing session after the first failed connection", async () => {
  const database = mongoose.connection.db!;
  const target = new URL(process.env.INTEGRATION_MONGODB_URI!);
  const userId = new mongoose.Types.ObjectId();
  const sessionToken = randomUUID();
  const secret = randomUUID();
  const now = new Date();

  await database.collection("users").insertOne({
    _id: userId,
    name: "Local test user",
    email: "local@example.com",
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  });
  await database.collection("sessions").insertOne({
    userId,
    token: sessionToken,
    createdAt: now,
    updatedAt: now,
    expiresAt: new Date(now.getTime() + 60_000),
  });
  await mongoose.disconnect();

  let isReachable = false;
  let connectionAttempts = 0;
  const gate = createServer((socket) => {
    connectionAttempts++;
    if (!isReachable) {
      socket.destroy();
      return;
    }
    const upstream = connect(Number(target.port), target.hostname);
    socket.on("close", () => upstream.destroy());
    upstream.on("close", () => socket.destroy());
    socket.on("error", () => upstream.destroy());
    upstream.on("error", () => socket.destroy());
    socket.pipe(upstream).pipe(socket);
  });
  gate.listen(0, "127.0.0.1");
  await once(gate, "listening");
  const address = gate.address();
  if (!address || typeof address === "string") throw new Error("No TCP port");

  const baseURL = "http://localhost:3000";
  vi.stubEnv(
    "MONGODB_URI",
    `mongodb://127.0.0.1:${address.port}/${database.databaseName}?directConnection=true`,
  );
  vi.stubEnv("BETTER_AUTH_SECRET", secret);
  vi.stubEnv("BETTER_AUTH_URL", baseURL);

  try {
    const { proxy } = await import("@/proxy");
    const { auth } = await import("@/infrastructure/auth/auth");
    const anonymous = await proxy(new NextRequest(baseURL));
    expect(anonymous.status).toBe(200);
    await setTimeout(50);
    expect(connectionAttempts).toBe(0);

    const signature = createHmac("sha256", secret)
      .update(sessionToken)
      .digest("base64");
    const headers = new Headers({
      cookie: `better-auth.session_token=${encodeURIComponent(`${sessionToken}.${signature}`)}`,
    });

    await expect(auth.api.getSession({ headers })).rejects.toThrow();
    isReachable = true;

    await expect(auth.api.getSession({ headers })).resolves.toMatchObject({
      user: { id: userId.toHexString() },
    });

    const recoveredDatabase = mongoose.connection.db!;
    const expectedIndexes = [
      ["users", { key: { email: 1 }, unique: true }],
      ["sessions", { name: "sessions_token_uidx" }],
      ["sessions", { name: "sessions_userId_idx" }],
      ["accounts", { name: "accounts_userId_idx" }],
      ["verification", { name: "verification_identifier_idx" }],
    ] as const;
    const findIndexes = () =>
      Promise.all(
        expectedIndexes.map(async ([collection, shape]) => {
          const indexes = await recoveredDatabase
            .collection(collection)
            .indexes()
            .catch(() => []);
          return indexes.find((index) =>
            "name" in shape
              ? index.name === shape.name
              : index.unique && index.key.email === 1,
          );
        }),
      );
    const deadline = Date.now() + 2_000;
    let indexes = await findIndexes();
    while (indexes.includes(undefined) && Date.now() < deadline) {
      await setTimeout(25);
      indexes = await findIndexes();
    }
    expect(indexes).toEqual(
      expectedIndexes.map(([, shape]) => expect.objectContaining(shape)),
    );

    headers.set("origin", baseURL);
    const signOut = await auth.handler(
      new Request(`${baseURL}/api/auth/sign-out`, { method: "POST", headers }),
    );
    expect(signOut.status).toBe(200);
    await expect(auth.api.getSession({ headers })).resolves.toBeNull();
  } finally {
    await mongoose.disconnect();
    gate.close();
    vi.unstubAllEnvs();
    await mongoose.connect(process.env.INTEGRATION_MONGODB_URI!, {
      dbName: database.databaseName,
      appName: database.databaseName,
    });
  }
}, 60_000);
