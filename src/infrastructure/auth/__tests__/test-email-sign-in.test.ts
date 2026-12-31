import { randomBytes } from "node:crypto";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import {
  getTestDatabaseEmailSignInConfig,
  getTestEmailSignInConfig,
  testEmailSignInOptions,
} from "@/infrastructure/auth/test-email-sign-in";

const fixtureEmail = "owner@example.invalid";
const fixturePassword = "fixture-only-password-2026!";
const targetEnv = {
  NEXT_PUBLIC_TEST_EMAIL_SIGN_IN: "true",
  VERCEL_PROJECT_PRODUCTION_URL: "volleybro-test.vercel.app",
  BETTER_AUTH_URL: "https://volleybro-test.vercel.app",
  TEST_SITE_USER_EMAIL: fixtureEmail,
};

describe("test email sign-in deployment", () => {
  it.each([
    {},
    { ...targetEnv, NEXT_PUBLIC_TEST_EMAIL_SIGN_IN: "false" },
    { ...targetEnv, VERCEL_PROJECT_PRODUCTION_URL: "volleybro.vercel.app" },
    { ...targetEnv, VERCEL_PROJECT_PRODUCTION_URL: undefined },
    { ...targetEnv, BETTER_AUTH_URL: "https://volleybro.vercel.app" },
    {
      ...targetEnv,
      BETTER_AUTH_URL: "https://volleybro-test.vercel.app/other",
    },
    { ...targetEnv, TEST_SITE_USER_EMAIL: "" },
    { ...targetEnv, TEST_SITE_USER_EMAIL: "not-an-email" },
  ])("keeps password authentication disabled for %j", (env) => {
    expect(getTestEmailSignInConfig(env)).toBeUndefined();
    expect(testEmailSignInOptions("test", env)).toEqual({});
  });

  it("requires the actual test database", () => {
    expect(getTestDatabaseEmailSignInConfig("test", targetEnv)).toEqual({
      email: fixtureEmail,
    });
    for (const name of ["production", "sandbox", "admin", ""]) {
      expect(testEmailSignInOptions(name, targetEnv)).toEqual({});
    }
  });
});

const baseURL = "http://localhost:3000";
const fixture = async () => {
  const database = memoryAdapter({
    user: [],
    session: [],
    account: [],
    verification: [],
  });
  const options = {
    database,
    secret: randomBytes(32).toString("hex"),
    baseURL,
    logger: { disabled: true },
  } as const;
  const setup = betterAuth({
    ...options,
    emailAndPassword: { enabled: true, autoSignIn: false },
  });
  for (const email of [fixtureEmail, "outsider@example.invalid"]) {
    await setup.api.signUpEmail({
      body: { email, name: "Synthetic fixture", password: fixturePassword },
    });
  }
  return options;
};

const post = (
  auth: { handler: (request: Request) => Promise<Response> },
  path: string,
  body: unknown,
) =>
  auth.handler(
    new Request(`${baseURL}/api/auth/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: baseURL },
      body: JSON.stringify(body),
    }),
  );

describe("test email sign-in through Better Auth", () => {
  it("allows only the designated credential and disables email registration", async () => {
    const options = await fixture();
    const auth = betterAuth({
      ...options,
      ...testEmailSignInOptions("test", targetEnv),
    });
    const success = await post(auth, "sign-in/email", {
      email: fixtureEmail,
      password: fixturePassword,
    });
    expect(success.status).toBe(200);
    for (const [email, password] of [
      [fixtureEmail, "wrong-password"],
      ["outsider@example.invalid", fixturePassword],
    ]) {
      const result = await post(auth, "sign-in/email", { email, password });
      expect(result.status).toBe(401);
    }
    const newUser = await post(auth, "sign-up/email", {
      email: "new@example.invalid",
      name: "External fixture",
      password: fixturePassword,
    });
    expect(newUser.status).toBe(400);
  });

  it("does not accept the fixture password from a disabled deployment", async () => {
    const options = await fixture();
    const auth = betterAuth({
      ...options,
      ...testEmailSignInOptions("production", targetEnv),
    });
    const result = await post(auth, "sign-in/email", {
      email: fixtureEmail,
      password: fixturePassword,
    });
    expect(result.status).toBe(400);
  });
});
