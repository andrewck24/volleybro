import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  writeFile,
  chmod,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { git as gitIn, initRepository } from "./git-fixture.ts";

export const cli = fileURLToPath(
  new URL("../../release-controls.ts", import.meta.url),
);

export type WorkflowStep = {
  id?: string;
  name?: string;
  uses?: string;
  run?: string;
  if?: string;
  with: Record<string, string>;
  env?: Record<string, string>;
  "continue-on-error"?: boolean;
};
export type WorkflowJob = {
  name: string;
  steps: WorkflowStep[];
  needs?: string | string[];
  if?: string;
  environment?: string | { name: string };
  concurrency?: unknown;
  permissions: Record<string, string>;
  "cache-mode"?: string;
};
export type Workflow = {
  jobs: Record<string, WorkflowJob>;
  env?: Record<string, string>;
};
export type Fixture = Awaited<ReturnType<typeof fixture>>;
export type FixtureOptions = {
  changedFile?: string;
  changelogEntry?: boolean;
  releaseAuthVersion?: string;
  releaseAdapterVersion?: string;
  auth?: {
    released: string;
    next: string;
    live?: string;
    file?: string;
    releasedFile?: string;
  };
};
const lockfile = (version: string, adapter = "1.7.12") =>
  `packages:\n\n  '@better-auth/mongo-adapter@${adapter}':\n    resolution: {}\n\n  better-auth@${version}:\n    resolution: {}\n\nsnapshots:\n\n  '@better-auth/mongo-adapter@${adapter}(mongodb@7.9.1)': {}\n`;

export async function fixture(
  t: TestContext,
  {
    changedFile,
    changelogEntry = true,
    releaseAuthVersion,
    releaseAdapterVersion,
    auth,
  }: FixtureOptions = {},
) {
  const root = await mkdtemp(path.join(os.tmpdir(), "release-cli-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const repo = path.join(root, "repo"),
    bin = path.join(root, "bin");
  await mkdir(repo);
  await mkdir(bin);
  const git = (args: string[]) => gitIn(repo, ...args);
  initRepository(repo);
  await mkdir(path.join(repo, ".changeset"));
  await writeFile(
    path.join(repo, "package.json"),
    `${JSON.stringify(
      { name: "fixture", version: "1.0.0", dependencies: { secure: "1.0.0" } },
      null,
      2,
    )}\n`,
  );
  await writeFile(path.join(repo, "CHANGELOG.md"), "# Changes\n");
  await writeFile(path.join(repo, "pnpm-lock.yaml"), lockfile("1.7.12"));
  const authFile = auth?.file ?? "src/infrastructure/auth/auth.ts";
  const releasedAuthFile = auth?.releasedFile ?? authFile;
  const writeAuth = async (file: string, source: string) => {
    const target = path.join(repo, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, source);
  };
  if (auth) await writeAuth(releasedAuthFile, auth.released);
  git(["add", "."]);
  git(["commit", "-m", "deployed"]);
  const deployed = git(["rev-parse", "HEAD"]);
  git(["tag", "v1.0.0", deployed]);
  let live = deployed;
  if (auth?.live) {
    await writeAuth(releasedAuthFile, auth.live);
    git(["add", "."]);
    git(["commit", "-m", "released without approval"]);
    live = git(["rev-parse", "HEAD"]);
  }
  if (auth) {
    await writeAuth(authFile, auth.next);
    if (releasedAuthFile !== authFile)
      await rm(path.join(repo, releasedAuthFile));
    git(["add", "."]);
  }
  if (changedFile) {
    const contractPath = path.join(repo, changedFile);
    await mkdir(path.dirname(contractPath), { recursive: true });
    await writeFile(contractPath, "export const schemaRevision = 2;\n");
  }
  await writeFile(
    path.join(repo, ".changeset", "one.md"),
    "---\\nfixture: patch\\n---\\n",
  );
  if (releaseAuthVersion || releaseAdapterVersion)
    await writeFile(
      path.join(repo, "pnpm-lock.yaml"),
      lockfile(releaseAuthVersion ?? "1.7.12", releaseAdapterVersion),
    );
  git(["add", ".changeset/one.md", "pnpm-lock.yaml"]);
  git(["commit", "-m", "integrated change"]);
  const base = git(["rev-parse", "HEAD"]);
  git(["checkout", "-b", "changeset-release/main"]);
  await writeFile(
    path.join(repo, "package.json"),
    `${JSON.stringify(
      { name: "fixture", version: "1.0.1", dependencies: { secure: "1.0.0" } },
      null,
      2,
    )}\n`,
  );
  await writeFile(
    path.join(repo, "CHANGELOG.md"),
    changelogEntry
      ? "# Changes\n\n## [1.0.1]\n\n- Release changes\n"
      : "# Changes\n",
  );
  await rm(path.join(repo, ".changeset", "one.md"));
  git(["add", "-A"]);
  git(["commit", "-m", "release"]);
  const head = git(["rev-parse", "HEAD"]);
  git(["checkout", "main"]);
  git(["merge", "--no-ff", "changeset-release/main", "-m", "merge"]);
  const merge = git(["rev-parse", "HEAD"]);
  const remote = path.join(root, "origin.git");
  execFileSync("git", ["init", "--bare", remote]);
  git(["remote", "add", "origin", remote]);
  git(["push", "origin", "main", "changeset-release/main", "--tags"]);
  const eventPath = path.join(root, "event.json");
  await writeFile(
    eventPath,
    JSON.stringify({ ref: "refs/heads/main", before: base, after: merge }),
  );
  const statePath = path.join(root, "api.json");
  await writeFile(
    statePath,
    JSON.stringify({
      alias: "dpl_base",
      updatedAt: "1",
      baselineSha: live,
      calls: [],
      pr: {
        number: 1,
        state: "closed",
        merged: true,
        merge_commit_sha: merge,
        user: { login: "release-owner" },
        title: "release: update versions",
        base: { ref: "main", sha: base, repo: { full_name: "owner/repo" } },
        head: {
          ref: "changeset-release/main",
          sha: head,
          repo: { full_name: "owner/repo" },
        },
      },
      checks: [
        {
          name: "Verify",
          head_sha: head,
          app: { id: 15368 },
          status: "completed",
          conclusion: "success",
          started_at: "2026-10-01T00:00:00Z",
        },
      ],
      statuses: [
        {
          context: "Vercel – volleybro",
          creator: { id: 35613825, login: "vercel[bot]", type: "Bot" },
          url: `https://api.github.com/repos/owner/repo/statuses/${head}`,
          state: "success",
          updated_at: "2026-10-01T00:00:00Z",
        },
      ],
    }),
  );
  const stub = async (name: string, code: string) => {
    const p = path.join(bin, name);
    await writeFile(p, "#!/usr/bin/env node\n" + code);
    await chmod(p, 0o755);
  };
  await stub(
    "pnpm",
    "const fs=require('fs'),s=JSON.parse(fs.readFileSync(process.env.API_STATE)),a=process.argv.slice(2);s.calls.push(a);s.pnpmCwd=process.cwd();fs.writeFileSync(process.env.API_STATE,JSON.stringify(s));if(a.includes('--scope')||a.includes('promote')){console.error('User not found. (404)');process.exit(1);}if(!process.env.VERCEL_PROJECT_ID||!process.env.VERCEL_ORG_ID){console.error('Missing linked project context');process.exit(1);}console.log(JSON.stringify(a.includes('--prod')?{id:'dpl_cand',url:'candidate.test'}:{id:'dpl_preview',url:'random-preview.test'}));",
  );
  await stub(
    "gh",
    String.raw`const fs=require('fs'),cp=require('child_process');
const s=JSON.parse(fs.readFileSync(process.env.API_STATE)),a=process.argv.slice(2);let result;
if(a[0]==='api'){
  const route=a[1];
  if(/\/commits\/[0-9a-f]+\/pulls$/.test(route)){
    s.pullLookups=(s.pullLookups||0)+1;fs.writeFileSync(process.env.API_STATE,JSON.stringify(s));
    const merged=[{...s.pr,merged_at:s.pr.merged?'2026-10-01T00:00:00Z':null}];
    result=s.pullLookups<=(s.emptyLookups||0)?[]:s.commitPulls||merged;
  }
  else if(route.includes('/pulls/'))result=s.pr;
  else if(route.includes('/check-runs'))result={check_runs:s.checks};
  else if(route.includes('/statuses?'))result=s.statuses;
  else if(route.includes('/environments/'))result=s.environment||{protection_rules:[{type:'required_reviewers',reviewers:[{}]}]};
  else throw Error('Unexpected route '+route);
}else if(a[0]==='release'&&a[1]==='view'){if(!s.existingRelease)process.exit(1);result={tagName:'v1.0.1'};
}else if(a[0]==='release'&&a[1]==='create'){s.calls.push(a);s.existingRelease=true;fs.writeFileSync(process.env.API_STATE,JSON.stringify(s));result={};
}else throw Error('Unexpected gh action');
console.log(JSON.stringify(result));`,
  );
  const preload = path.join(root, "preload.mjs");
  await writeFile(
    preload,
    String.raw`import fs from 'node:fs';
let elapsed=0;const now=Date.now;Date.now=()=>now()+elapsed;
globalThis.setTimeout=(callback,ms)=>{elapsed+=ms;callback();return 0};
globalThis.fetch=async(u,options={})=>{
  const s=JSON.parse(fs.readFileSync(process.env.API_STATE)),url=new URL(u);
  const save=()=>fs.writeFileSync(process.env.API_STATE,JSON.stringify(s));
  if(options.method==='POST'){
    s.calls.push([url.pathname]);save();
    const match=url.pathname.match(/^\/v10\/projects\/test\/promote\/(dpl_cand)$/);
    if(!match)throw Error('Unexpected mutation '+url.pathname);
    if(s.mutationStatus)return new Response('',{status:s.mutationStatus});
    s.pendingAlias=match[1];s.remainingPolls=s.delayPolls||0;save();
    return new Response(null,{status:202});
  }
  if(url.pathname.includes('/v4/aliases/')){
    const requested=decodeURIComponent(url.pathname.split('/').at(-1));
    if(requested!=='app.test')throw Error('Unexpected alias '+requested);
    if(s.pendingAlias&&!s.neverTransition){if(s.remainingPolls>0)s.remainingPolls--;else{s.alias=s.pendingAlias;delete s.pendingAlias;}save();}
    return Response.json({alias:'app.test',deploymentId:s.alias,updatedAt:s.updatedAt});
  }
  if(url.pathname.includes('/v13/deployments/')){
    const id=url.pathname.split('/').at(-1);
    if(id==='dpl_cand')return Response.json({id,projectId:'test',readyState:s.readiness||'READY',target:'production',meta:{releaseSha:process.env.RELEASE_SHA},alias:[],...s.candidate});
    return Response.json({id,projectId:'test',readyState:'READY',target:'production',meta:{releaseSha:s.baselineSha}});
  }
  if(url.pathname==='/v10/projects/test/env'){if(s.envStatus)return new Response('',{status:s.envStatus});return Response.json({envs:s.envs||[]});}
  if(url.pathname==='/v9/projects/test')return Response.json(s.project||{id:'test',ssoProtection:{deploymentType:'all_except_custom_domains'}});
  if(url.pathname==='/v9/projects/test/domains')return Response.json(s.domains||{domains:[{name:'app.test',gitBranch:null}]});
  return new Response('',{status:200});
};`,
  );
  return {
    root,
    repo,
    remote,
    deployed,
    merge,
    head,
    git,
    eventPath,
    statePath,
    preload,
    env: {
      PATH: bin + ":" + process.env.PATH,
      API_STATE: statePath,
      RELEASE_SHA: merge,
      RELEASE_MODE: "normal",
      CONTROLLER_SHA: deployed,
      GITHUB_SHA: merge,
      VERCEL_TOKEN: "test",
      VERCEL_PROJECT: "test",
      VERCEL_PROJECT_ID: "test",
      VERCEL_ORG_ID: "team_test",
      PRODUCTION_ALIAS: "app.test",
      RELEASE_STATE_FILE: path.join(root, "staged.json"),

      GITHUB_OUTPUT: path.join(root, "output"),
      GITHUB_RUN_ID: "9",
      GITHUB_RUN_ATTEMPT: "1",
      GH_TOKEN: "test",
      GITHUB_EVENT_PATH: eventPath,
      GITHUB_REPOSITORY: "owner/repo",
      RELEASE_BOT_LOGIN: "release-owner",
      RELEASE_OWNER_LOGIN: "release-owner",
      GITHUB_ACTOR: "release-owner",
      GITHUB_TRIGGERING_ACTOR: "release-owner",
      GITHUB_EVENT_NAME: "push",
      GITHUB_REF: "refs/heads/main",
    } as { GITHUB_OUTPUT: string; RELEASE_STATE_FILE: string } & Record<
      string,
      string | undefined
    >,
  };
}

export function run(
  f: Fixture,
  action: string,
  extra: Record<string, string | undefined> = {},
) {
  return spawnSync(process.execPath, ["--import", f.preload, cli, action], {
    cwd: f.repo,
    env: { ...process.env, ...f.env, ...extra },
    encoding: "utf8",
  });
}

export async function updateApi(f: Fixture, values: Record<string, unknown>) {
  const current = JSON.parse(await readFile(f.statePath, "utf8"));
  await writeFile(f.statePath, JSON.stringify({ ...current, ...values }));
}

export async function prepareFinalRelease(f: Fixture) {
  assert.equal(run(f, "stage").status, 0);
  await updateApi(f, { alias: "dpl_cand" });
}

export async function outputsOf(f: Fixture) {
  const text = await readFile(f.env.GITHUB_OUTPUT, "utf8");
  return Object.fromEntries(
    text
      .trim()
      .split("\n")
      .map((line) => [
        line.slice(0, line.indexOf("=")),
        line.slice(line.indexOf("=") + 1),
      ]),
  );
}
