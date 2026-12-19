import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { wranglerDeployArgs } from "./wrangler-deploy-args.mjs";

const CREDENTIAL_HELP =
  "In the production Worker's Settings > Build > Build variables and secrets, set CLOUDFLARE_ACCOUNT_ID to the production account ID and CLOUDFLARE_API_TOKEN as a secret with D1 Write on that account and the existing build/deploy permissions.";

export async function deployContent({ run, env, config }) {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID?.toLowerCase();
  if (!/^[0-9a-f]{32}$/u.test(accountId ?? "") || !env.CLOUDFLARE_API_TOKEN) {
    throw new Error(
      `Content deployment requires Cloudflare credentials. ${CREDENTIAL_HELP}`,
    );
  }

  const bindings = config.d1_databases?.filter(
    (binding) => binding.binding === "BLUEPRINT_DB",
  );
  const databaseId = bindings?.[0]?.database_id?.toLowerCase();
  if (
    bindings?.length !== 1 ||
    bindings[0].preview_database_id !== undefined ||
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u.test(databaseId ?? "") ||
    (config.account_id && config.account_id.toLowerCase() !== accountId)
  ) {
    throw new Error(
      "Expected one production BLUEPRINT_DB binding in wrangler.jsonc for this account.",
    );
  }

  const fingerprint = createHash("sha256")
    .update(JSON.stringify({ kind: "d1", identity: [accountId, databaseId] }))
    .digest("hex");
  const migrate = [
    "exec",
    "emdash",
    "migrate",
    "--d1",
    databaseId,
    "--account-id",
    accountId,
  ];
  const deploy = wranglerDeployArgs(env);

  await run("Build Blueprint content", process.execPath, [
    "build/blueprint.mjs",
    "--remote",
  ]);
  await run("Upload Blueprint pages", process.execPath, [
    "build/upload-pages.mjs",
    "--remote",
  ]);

  let status;
  try {
    status = JSON.parse(
      await run(
        "Read EmDash migration status",
        "pnpm",
        [...migrate, "--status", "--json"],
        true,
      ),
    );
  } catch {
    throw new Error(
      `EmDash migration status failed. Verify the production D1 target and manifest. ${CREDENTIAL_HELP}`,
    );
  }
  if (
    status?.target?.kind !== "d1" ||
    status.target.accountId !== accountId ||
    status.target.resourceId !== databaseId ||
    status.target.fingerprint !== fingerprint ||
    !Array.isArray(status.unknownApplied) ||
    !Array.isArray(status.pending)
  ) {
    throw new Error(
      "EmDash migration status did not confirm the expected production D1 target.",
    );
  }
  if (status.lock) {
    throw new Error(
      "The EmDash migration lock is held. Follow the manual recovery in docs/agents/blueprint.md.",
    );
  }
  if (status.unknownApplied.length > 0) {
    throw new Error(
      "Production D1 has unknown EmDash migrations. Reconcile the installed version and migration history before retrying.",
    );
  }
  if (status.pending.length > 0) {
    console.log(`Pending EmDash migrations: ${status.pending.join(", ")}`);
    await run(
      `Apply EmDash migrations. If credentials failed: ${CREDENTIAL_HELP} For a held lock, see docs/agents/blueprint.md`,
      "pnpm",
      [...migrate, "--expected-target-fingerprint", fingerprint],
    );
  }

  await run("Deploy Blueprint Worker", "pnpm", deploy);
  await smokeTest();
}

async function smokeTest() {
  const url =
    "https://volleybro-blueprint.andrewck24.workers.dev/api/change-summaries";
  let failure;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
      });
      await response.body?.cancel();
      if (response.status === 200) return;
      failure = `HTTP ${response.status}`;
    } catch {
      failure = "request failed or timed out";
    }
    if (attempt < 3) await delay(2_000);
  }
  throw new Error(
    `Blueprint Worker was deployed, but GET /api/change-summaries failed after 3 attempts (${failure}).`,
  );
}
