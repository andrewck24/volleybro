import { deployContent } from "./content-deployment.mjs";

const accountId = "a".repeat(32);
const databaseId = "079d5cc7-4d2f-4fcd-809f-ea1a62af546a";
const fingerprint =
  "821750a13c5ea2c9f9e6ba3293622869329e9adcc5679381b27556ce7b37490d";

function deployment(lock?: { id: string }) {
  const env = {
    CLOUDFLARE_ACCOUNT_ID: accountId,
    CLOUDFLARE_API_TOKEN: "test",
  };
  const config = {
    d1_databases: [{ binding: "BLUEPRINT_DB", database_id: databaseId }],
  };
  const status = JSON.stringify({
    target: { kind: "d1", accountId, resourceId: databaseId, fingerprint },
    pending: lock ? [] : ["test_migration"],
    unknownApplied: [],
    lock,
  });
  const run = jest.fn(async (_step, _command, args: string[]) =>
    args.includes("--status") ? status : "",
  );
  return {
    run,
    deploy: () => deployContent({ run, env, config }),
  };
}

describe("deployContent", () => {
  let probe: jest.SpiedFunction<typeof fetch>;

  beforeEach(() => {
    probe = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("[]"));
  });

  afterEach(() => {
    probe.mockRestore();
  });

  it("builds and uploads before migrating, then deploys and probes the Worker", async () => {
    const { deploy, run } = deployment();
    await deploy();
    expect(run.mock.calls.map(([, , args]) => args.slice(0, 3))).toEqual([
      ["build/blueprint.mjs", "--remote"],
      ["build/upload-pages.mjs", "--remote"],
      ["exec", "emdash", "migrate"],
      ["exec", "emdash", "migrate"],
      ["exec", "wrangler", "deploy"],
    ]);
    expect(run.mock.calls[2][2]).toEqual([
      "exec",
      "emdash",
      "migrate",
      "--d1",
      databaseId,
      "--account-id",
      accountId,
      "--status",
      "--json",
    ]);
    expect(run.mock.calls[3][2]).toEqual([
      "exec",
      "emdash",
      "migrate",
      "--d1",
      databaseId,
      "--account-id",
      accountId,
      "--expected-target-fingerprint",
      fingerprint,
    ]);
    expect(probe.mock.calls[0][0]).toBe(
      "https://volleybro-blueprint.andrewck24.workers.dev/api/change-summaries",
    );
    expect(probe.mock.invocationCallOrder[0]).toBeGreaterThan(
      run.mock.invocationCallOrder[4],
    );
  });

  it("stops before applying or deploying when the lock is held even with no pending migrations", async () => {
    const { deploy, run } = deployment({ id: "123" });
    await expect(deploy()).rejects.toThrow("migration lock is held");
    expect(run).toHaveBeenCalledTimes(3);
    expect(probe).not.toHaveBeenCalled();
  });

  it("stops before deploying when the migration fails", async () => {
    const { deploy, run } = deployment();
    const runStep = run.getMockImplementation()!;
    run.mockImplementation(async (step, command, args) => {
      if (args.includes("--expected-target-fingerprint")) {
        throw new Error("Migration failed");
      }
      return runStep(step, command, args);
    });
    await expect(deploy()).rejects.toThrow("Migration failed");
    expect(run).toHaveBeenCalledTimes(4);
    expect(probe).not.toHaveBeenCalled();
  });
});
