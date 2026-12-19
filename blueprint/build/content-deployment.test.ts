import { deployContent } from "./content-deployment.mjs";

jest.mock("node:timers/promises", () => ({ setTimeout: async () => {} }));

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
    worker: { env: { BLUEPRINT_DB: { type: "d1", id: databaseId } } },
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
      ["exec", "cf", "deploy"],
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
    expect(run.mock.calls[4][2].slice(0, 6)).toEqual([
      "exec",
      "cf",
      "deploy",
      "--prebuilt",
      "--mode",
      "production",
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

  it("leaves the old Worker active after an interrupted apply and retries after operator recovery", async () => {
    const { deploy, run } = deployment();
    const original = run.getMockImplementation()!;
    const writes: string[] = [];
    let isLockHeld = false;
    let hasDeployed = false;
    run.mockImplementation(async (step, command, args) => {
      if (args.includes("--status")) {
        return JSON.stringify({
          target: {
            kind: "d1",
            accountId,
            resourceId: databaseId,
            fingerprint,
          },
          pending: writes.includes("second") ? [] : ["second"],
          unknownApplied: [],
          lock: isLockHeld ? { id: "123" } : undefined,
        });
      }
      if (args.includes("--expected-target-fingerprint")) {
        if (!writes.includes("first")) {
          writes.push("first");
          isLockHeld = true;
          throw new Error("Migration failed after first write");
        }
        writes.push("second");
      }
      if (args.includes("deploy")) hasDeployed = true;
      return original(step, command, args);
    });

    await expect(deploy()).rejects.toThrow(
      "Migration failed after first write",
    );
    expect(writes).toEqual(["first"]);
    expect(hasDeployed).toBe(false);
    await expect(deploy()).rejects.toThrow("migration lock is held");
    expect(writes).toEqual(["first"]);
    expect(hasDeployed).toBe(false);
    writes.push("second");
    isLockHeld = false;
    await deploy();
    expect(writes).toEqual(["first", "second"]);
    expect(hasDeployed).toBe(true);
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it("does not deploy when another job acquires the lock after status", async () => {
    const { deploy, run } = deployment();
    const original = run.getMockImplementation()!;
    let isLockHeld = false;
    let hasDeployed = false;
    run.mockImplementation(async (step, command, args) => {
      if (args.includes("--status")) {
        const status = await original(step, command, args);
        isLockHeld = true;
        return status;
      }
      if (args.includes("--expected-target-fingerprint") && isLockHeld) {
        throw new Error("Migration lock acquired by another job");
      }
      if (args.includes("deploy")) hasDeployed = true;
      return original(step, command, args);
    });

    await expect(deploy()).rejects.toThrow(
      "Migration lock acquired by another job",
    );
    expect(isLockHeld).toBe(true);
    expect(hasDeployed).toBe(false);
    expect(probe).not.toHaveBeenCalled();
  });

  it("fails after three probe attempts and says the Worker was deployed", async () => {
    probe.mockImplementation(async () => new Response("", { status: 503 }));
    const { deploy, run } = deployment();
    await expect(deploy()).rejects.toThrow(
      "Worker was deployed, but GET /api/change-summaries failed after 3 attempts (HTTP 503)",
    );
    expect(
      run.mock.calls.filter(([, , args]) => args.includes("deploy")),
    ).toHaveLength(1);
    expect(probe).toHaveBeenCalledTimes(3);
  });
});
