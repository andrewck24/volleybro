import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const blueprintRoot = path.join(__dirname, "..");
let home: string;
let site: string;

beforeAll(() => {
  home = mkdtempSync(path.join(tmpdir(), "blueprint-deploy-"));
  site = path.join(home, "site");
  mkdirSync(site);
  writeFileSync(path.join(site, "index.html"), "Blueprint");
});

afterAll(() => rmSync(home, { recursive: true }));

function run(command: string, args: string[], ciEnv: Record<string, string>) {
  const { status, stdout, stderr } = spawnSync(command, args, {
    cwd: blueprintRoot,
    encoding: "utf8",
    env: {
      NODE_ENV: "test",
      PATH: process.env.PATH,
      HOME: home,
      CF_SEND_TELEMETRY: "false",
      ...ciEnv,
    },
  });
  return { status, output: stdout + stderr };
}

function runBin(name: string, args: string[], ciEnv: Record<string, string>) {
  return run(path.join(blueprintRoot, "node_modules/.bin", name), args, ciEnv);
}

function deployProduction(ciEnv: Record<string, string>) {
  return runBin(
    "cf",
    ["deploy", site, "--mode", "production", "--dry-run"],
    ciEnv,
  );
}

describe("production deployment", () => {
  it.each([
    ["another branch", { WORKERS_CI: "1", WORKERS_CI_BRANCH: "fast/x" }],
    ["an unnamed branch", { WORKERS_CI: "1" }],
  ])("is refused in a Workers build of %s", (_name, ciEnv) => {
    const { status, output } = deployProduction(ciEnv);

    expect(output).toContain("Only a build of main may deploy production");
    expect(status).not.toBe(0);
  });

  it.each([
    [
      "in a Workers build of main",
      { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" },
    ],
    ["outside Workers Builds", {}],
  ])("is accepted %s", (_name, ciEnv) => {
    expect(deployProduction(ciEnv)).toMatchObject({ status: 0 });
  });
});

it("refuses wrangler, which does not read cloudflare.config.ts", () => {
  const { status, output } = runBin(
    "wrangler",
    [
      "deploy",
      "--assets",
      site,
      "--name",
      "volleybro-blueprint",
      "--compatibility-date",
      "2026-10-13",
      "--dry-run",
    ],
    { WORKERS_CI: "1", WORKERS_CI_BRANCH: "fast/x" },
  );

  expect(output).toContain("The Blueprint deploys with cf, not wrangler");
  expect(status).not.toBe(0);
});

it("lets a Workers build of another branch deploy a preview", () => {
  const evaluateForPreview = `
    const { default: config } = await import("./cloudflare.config.ts");
    const { worker } = await config({ isPreview: true, mode: undefined });
    console.log(worker.name);
  `;

  expect(
    run("node", ["--input-type=module", "--eval", evaluateForPreview], {
      WORKERS_CI: "1",
      WORKERS_CI_BRANCH: "fast/x",
    }),
  ).toEqual({ status: 0, output: "volleybro-blueprint\n" });
});
