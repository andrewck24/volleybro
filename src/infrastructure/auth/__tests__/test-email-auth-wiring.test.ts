import { randomBytes } from "node:crypto";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { connectToMongoDB } from "@/infrastructure/db/mongoose/connect-to-mongodb";
import { authModels } from "@/infrastructure/auth/auth-models";

let adapter: ReturnType<typeof memoryAdapter>;
vi.mock("better-auth/adapters/mongodb", () => ({
  mongodbAdapter: () => adapter,
}));
vi.mock("@/infrastructure/auth/auth-hook", () => ({
  handleUserCreated: vi.fn(),
}));

const origin = "https://volleybro-test.vercel.app";
const email = "fixture@example.invalid";
const password = "synthetic-wiring-password";
const connect = vi.mocked(connectToMongoDB);

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_TEST_EMAIL_SIGN_IN", "true");
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "volleybro-test.vercel.app");
  vi.stubEnv("BETTER_AUTH_URL", origin);
  vi.stubEnv("BETTER_AUTH_SECRET", randomBytes(32).toString("hex"));
  vi.stubEnv("AUTH_GOOGLE_ID", "fixture-google-id");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "fixture-google-secret");
  vi.stubEnv("TEST_SITE_USER_EMAIL", email);
  connect.mockReset();
});

afterEach(() => vi.unstubAllEnvs());

const connectFixture = async (databaseName: string) => {
  const store = { users: [], sessions: [], accounts: [], verification: [] };
  adapter = memoryAdapter(store);
  const client = { db: () => ({ databaseName }) };
  connect.mockResolvedValue({ getClient: () => client } as never);
  const fixture = betterAuth({
    ...authModels,
    baseURL: origin,
    secret: process.env.BETTER_AUTH_SECRET,
    database: adapter,
    emailAndPassword: { enabled: true, autoSignIn: false },
    logger: { disabled: true },
  });
  await fixture.api.signUpEmail({
    body: { name: "Synthetic fixture", email, password },
  });
  return store;
};

const post = (
  auth: { handler: (request: Request) => Promise<Response> },
  path: string,
  body: unknown,
  cookie = "",
) =>
  auth.handler(
    new Request(`${origin}/api/auth/${path}`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json", cookie },
      body: JSON.stringify(body),
    }),
  );

const sessionCookie = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");

const signIn = async () => {
  const store = await connectFixture("test");
  const { auth } = await import("@/infrastructure/auth/auth");
  const response = await post(auth, "sign-in/email", { email, password });
  const cookie = sessionCookie(response);
  const [user] = store.users as unknown as [
    { id: string; name: string; image?: string },
  ];
  return { store, auth, cookie, user };
};

describe("test sign-in wiring", () => {
  it("checks the connected database before exposing the form and authenticates the configured fixture through the app handler", async () => {
    const store = await connectFixture("test");
    const { auth, canUseTestEmailSignIn } =
      await import("@/infrastructure/auth/auth");
    expect(await canUseTestEmailSignIn()).toBe(true);
    const response = await post(auth, "sign-in/email", { email, password });
    expect(response.status).toBe(200);
    expect(store.sessions).toHaveLength(1);
    const session = await auth.api.getSession({
      headers: new Headers({ cookie: sessionCookie(response) }),
    });
    expect(session?.user.email).toBe(email);
    const refused = await post(auth, "sign-up/email", {
      name: "Synthetic visitor",
      email: "new@example.invalid",
      password,
    });
    expect(refused.status).toBe(400);
    expect(store.users).toHaveLength(1);
    expect(store.sessions).toHaveLength(1);
  });

  it("saves a valid name change of the signed-in account", async () => {
    const { auth, cookie, user } = await signIn();
    const response = await post(
      auth,
      "update-user",
      { userId: user.id, name: "  Renamed fixture  " },
      cookie,
    );
    expect(response.status).toBe(200);
    expect(user.name).toBe("Renamed fixture");
  });

  it("refuses an account change that names another account", async () => {
    const { auth, cookie, user } = await signIn();
    const response = await post(
      auth,
      "update-user",
      { userId: "another-account", name: "Renamed fixture" },
      cookie,
    );
    expect(response.status).toBe(401);
    expect(user.name).toBe("Synthetic fixture");
  });

  it("refuses an image on an account change", async () => {
    const { auth, cookie, user } = await signIn();
    const response = await post(
      auth,
      "update-user",
      { userId: user.id, image: "https://example.invalid/picture.png" },
      cookie,
    );
    expect(response.status).toBe(400);
    expect(user.image).toBeFalsy();
  });

  it("refuses another account's valid password", async () => {
    const store = await connectFixture("test");
    const other = { email: "other@example.invalid", password };
    await betterAuth({
      ...authModels,
      baseURL: origin,
      secret: process.env.BETTER_AUTH_SECRET,
      database: adapter,
      emailAndPassword: { enabled: true, autoSignIn: false },
      logger: { disabled: true },
    }).api.signUpEmail({ body: { name: "Other fixture", ...other } });
    const { auth } = await import("@/infrastructure/auth/auth");
    const response = await post(auth, "sign-in/email", other);
    expect(response.status).toBe(401);
    expect(store.sessions).toHaveLength(0);
  });

  it.each(["production", "sandbox"])(
    "rejects a valid fixture password against database %s",
    async (name) => {
      const store = await connectFixture(name);
      const { auth, canUseTestEmailSignIn } =
        await import("@/infrastructure/auth/auth");
      expect(await canUseTestEmailSignIn()).toBe(false);
      const response = await post(auth, "sign-in/email", { email, password });
      expect(response.status).toBe(400);
      expect(store.sessions).toHaveLength(0);
    },
  );

  it("keeps the disabled project out of the database eligibility check", async () => {
    vi.stubEnv("NEXT_PUBLIC_TEST_EMAIL_SIGN_IN", "false");
    const { canUseTestEmailSignIn } =
      await import("@/infrastructure/auth/auth");
    expect(await canUseTestEmailSignIn()).toBe(false);
    expect(connect).not.toHaveBeenCalled();
  });

  it("hides the form when the eligible project's database is unavailable", async () => {
    connect.mockRejectedValue(new Error("Synthetic connect failure"));
    const { canUseTestEmailSignIn } =
      await import("@/infrastructure/auth/auth");
    expect(await canUseTestEmailSignIn()).toBe(false);
  });

  it("still initiates Google sign-in on the eligible project", async () => {
    await connectFixture("test");
    const { auth } = await import("@/infrastructure/auth/auth");
    const response = await post(auth, "sign-in/social", {
      provider: "google",
      callbackURL: "/home",
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(new URL(body.url).hostname).toBe("accounts.google.com");
  });
});
