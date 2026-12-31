import { createHmac, randomUUID } from "node:crypto";
import mongoose from "mongoose";

vi.unmock("@/infrastructure/auth/auth");

it("validates and trims names at the real update endpoint", async () => {
  const secret = randomUUID();
  const token = randomUUID();
  const id = new mongoose.Types.ObjectId();
  const now = new Date();
  const database = mongoose.connection.getClient().db();
  vi.stubEnv("BETTER_AUTH_SECRET", secret);
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
  vi.stubEnv("AUTH_GOOGLE_ID", "test-client");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "test-secret");
  await database.collection("users").insertOne({
    _id: id,
    name: "Old",
    image: "https://example.com/stored.png",
    email: "test@example.com",
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  });
  await database.collection("sessions").insertOne({
    userId: id,
    token,
    createdAt: now,
    updatedAt: now,
    expiresAt: new Date(now.getTime() + 60000),
  });
  const { auth } = await import("@/infrastructure/auth/auth");
  const signature = createHmac("sha256", secret).update(token).digest("base64");
  const headers = {
    origin: "http://localhost:3000",
    "content-type": "application/json",
    cookie: `better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}; __Secure-better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`,
  };
  expect(
    await auth.api.getSession({ headers: new Headers(headers) }),
  ).toMatchObject({ user: { id: id.toHexString() } });
  const otherId = new mongoose.Types.ObjectId();
  await database.collection("users").insertOne({
    _id: otherId,
    name: "Other",
    email: "other@example.invalid",
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  });
  for (const body of [
    { name: "Bad" },
    { name: "Bad", userId: otherId.toHexString() },
  ]) {
    const refused = await auth.handler(
      new Request("http://localhost:3000/api/auth/update-user", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      }),
    );
    expect(refused.status).toBe(401);
    expect(
      (await database.collection("users").findOne({ _id: id }))?.name,
    ).toBe("Old");
    expect(
      (await database.collection("users").findOne({ _id: otherId }))?.name,
    ).toBe("Other");
  }
  for (const name of ["", "   ", "a".repeat(41), null]) {
    const response = await auth.handler(
      new Request("http://localhost:3000/api/auth/update-user", {
        method: "POST",
        headers,
        body: JSON.stringify({ name, userId: id.toHexString() }),
      }),
    );
    expect(response.status).toBe(400);
    expect(
      (await database.collection("users").findOne({ _id: id }))?.name,
    ).toBe("Old");
  }
  const imageResponse = await auth.handler(
    new Request("http://localhost:3000/api/auth/update-user", {
      method: "POST",
      headers,
      body: JSON.stringify({
        image: "https://example.com/new.png",
        userId: id.toHexString(),
      }),
    }),
  );
  expect(imageResponse.status).toBe(400);
  expect((await database.collection("users").findOne({ _id: id }))?.image).toBe(
    "https://example.com/stored.png",
  );
  const response = await auth.handler(
    new Request("http://localhost:3000/api/auth/update-user", {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "  New  ", userId: id.toHexString() }),
    }),
  );
  expect(response.status).toBe(200);
  expect(
    (await database.collection("users").findOne({ _id: id }))?.userId,
  ).toBeUndefined();
  expect((await database.collection("users").findOne({ _id: id }))?.name).toBe(
    "New",
  );
  await database
    .collection("users")
    .updateOne({ _id: id }, { $set: { emailVerified: false } });
  await database.collection("accounts").insertOne({
    userId: id,
    accountId: "google-sub",
    providerId: "google",
    createdAt: now,
    updatedAt: now,
  });
  const start = await auth.handler(
    new Request("http://localhost:3000/api/auth/sign-in/social", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify({ provider: "google", callbackURL: "/user" }),
    }),
  );
  const startData = await start.json();
  const state = new URL(startData.url).searchParams.get("state");
  const stateCookie = start.headers
    .getSetCookie()
    .map((item) => item.split(";")[0])
    .join("; ");
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const idToken = `${encode({ alg: "none" })}.${encode({ sub: "google-sub", email: "test@example.com", email_verified: true, name: "Google name", picture: "https://example.com/google.png" })}.`;
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            access_token: "synthetic-token",
            token_type: "Bearer",
            id_token: idToken,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
    ),
  );
  const callback = await auth.handler(
    new Request(
      `http://localhost:3000/api/auth/callback/google?code=synthetic&state=${state}`,
      { headers: { cookie: stateCookie } },
    ),
  );
  expect(callback.headers.get("location")).toBe("/user");
  expect(await database.collection("users").findOne({ _id: id })).toMatchObject(
    {
      name: "New",
      image: "https://example.com/stored.png",
      emailVerified: true,
    },
  );
  const sessionResponse = await auth.handler(
    new Request("http://localhost:3000/api/auth/get-session", { headers }),
  );
  const cachedCookies = sessionResponse.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0] ?? "")
    .filter((cookie) => cookie.includes("session_data="));
  expect(cachedCookies).not.toHaveLength(0);
  await database.collection("sessions").deleteOne({ token });
  const revokedResponse = await auth.handler(
    new Request("http://localhost:3000/api/auth/update-user", {
      method: "POST",
      headers: {
        ...headers,
        cookie: `${headers.cookie}; ${cachedCookies.join("; ")}`,
      },
      body: JSON.stringify({
        name: "After revocation",
        userId: id.toHexString(),
      }),
    }),
  );
  expect(revokedResponse.status).toBe(401);
  expect((await database.collection("users").findOne({ _id: id }))?.name).toBe(
    "New",
  );
  vi.unstubAllGlobals();
  await database.collection("accounts").deleteOne({ userId: id });
  await database.collection("users").deleteOne({ _id: otherId });
  await database.collection("users").deleteOne({ _id: id });
  await database.collection("sessions").deleteOne({ token });
  vi.unstubAllEnvs();
}, 30_000);
