jest.mock("@/lib/auth-hook", () => ({ handleUserCreated: jest.fn() }));
jest.mock("better-auth", () => ({
  betterAuth: (options: unknown) => ({ options }),
}));
jest.mock("better-auth/adapters/mongodb", () => ({
  mongodbAdapter: jest.fn(),
}));
jest.mock("@/lib/data/mongodb", () => ({
  __esModule: true,
  default: { db: () => ({}) },
}));

afterEach(() => jest.restoreAllMocks());

it.each<[NodeJS.ProcessEnv["NODE_ENV"] | undefined, number]>([
  ["development", 365],
  ["production", 7],
  [undefined, 7],
])("sets the session lifetime for NODE_ENV=%s", async (environment, days) => {
  const env = { ...process.env };
  if (environment === undefined) Reflect.deleteProperty(env, "NODE_ENV");
  else env.NODE_ENV = environment;
  jest.replaceProperty(process, "env", env);

  await jest.isolateModulesAsync(async () => {
    const { auth } = await import("@/lib/auth");
    expect(auth.options.session?.expiresIn).toBe(days * 24 * 60 * 60);
  });
});
