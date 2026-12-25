import {
  assertExistingTagSha,
  assertTagSha,
  command,
  currentAlias,
  fail,
  loadState,
  packageVersion,
  remoteTagSha,
  shaAt,
  validateConfiguredPlatform,
} from "./core.ts";
import {
  assertProductionQAReceipt,
  verifyProductionQAApproval,
} from "./production-qa-receipt.ts";

export async function finalize() {
  const state = await loadState();
  validateConfiguredPlatform(state);
  assertProductionQAReceipt(state);
  await verifyProductionQAApproval(state);
  const production = await currentAlias();
  if (
    production.deploymentId !== state.candidateId ||
    production.sha !== state.sha
  )
    fail(
      "Cannot create release evidence before candidate is confirmed on production",
    );
  const version = await packageVersion(state.sha);
  const tag = `v${version}`;
  const local = await command("git", [
    "rev-parse",
    "--verify",
    `${tag}^{}`,
  ]).catch(() => "");
  assertTagSha(local, state.sha, tag);
  let remote = await remoteTagSha(tag);
  if (!remote) {
    if (!local) await command("git", ["tag", tag, state.sha]);
    let pushError;
    await command("git", ["push", "origin", `refs/tags/${tag}`]).catch(
      (error) => {
        pushError = error;
      },
    );
    remote = await remoteTagSha(tag);
    if (!remote && pushError) throw pushError;
  }
  assertExistingTagSha(remote, state.sha, tag);
  const existing = await command("gh", [
    "release",
    "view",
    tag,
    "--json",
    "tagName",
  ]).catch(() => "");
  if (!existing) {
    const notes = changelogEntry(
      await shaAt(state.sha, "CHANGELOG.md"),
      version,
    );
    await command("gh", [
      "release",
      "create",
      tag,
      "--target",
      state.sha,
      "--title",
      tag,
      ...(notes ? ["--notes", notes] : []),
      ...(notes ? [] : ["--generate-notes"]),
    ]);
  }
}

function changelogEntry(changelog: string, version: string) {
  const lines = changelog.split("\n");
  const start = lines.findIndex((line) => line.startsWith(`## [${version}]`));
  if (start === -1) return "";
  const end = lines.findIndex(
    (line, index) => index > start && line.startsWith("## "),
  );
  return lines
    .slice(start + 1, end === -1 ? undefined : end)
    .join("\n")
    .trim();
}
