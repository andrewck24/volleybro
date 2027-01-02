import type { createFixture } from "./session-fixture";

export function signedInUser(
  name: "OWNER" | "OUTSIDER" | "RECORDER",
): Awaited<ReturnType<typeof createFixture>> {
  const input = process.env[`SIGNED_IN_${name}`];
  if (!input) throw new Error("Run this suite through `pnpm test:signed-in`");
  return JSON.parse(input);
}
