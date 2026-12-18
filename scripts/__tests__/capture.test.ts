import assert from "node:assert/strict";
import test from "node:test";

import {
  assertSixPlayerLineup,
  hasSessionLifetimeForCapture,
} from "../capture/checks.ts";

test("capture only accepts sessions with more than six days and one hour left", () => {
  const now = Date.parse("2026-01-01T00:00:00Z");
  const session = (hours: number) => ({
    session: {
      expiresAt: new Date(now + hours * 60 * 60 * 1000).toISOString(),
    },
  });

  assert.equal(hasSessionLifetimeForCapture(session(365 * 24), now), true);
  assert.equal(hasSessionLifetimeForCapture(session(6 * 24 + 2), now), true);
  assert.equal(hasSessionLifetimeForCapture(session(6 * 24 + 1), now), false);
  assert.equal(hasSessionLifetimeForCapture(session(6 * 24), now), false);
  assert.equal(hasSessionLifetimeForCapture(session(-1), now), false);
  assert.equal(hasSessionLifetimeForCapture(null, now), false);
  assert.equal(hasSessionLifetimeForCapture({}, now), false);
  assert.equal(hasSessionLifetimeForCapture({ session: {} }, now), false);
});

test("six-player check fails unless the set has six starters", () => {
  const game = (ids: (string | null)[]) => ({
    sets: [{ lineups: { home: { starting: ids.map((id) => ({ id })) } } }],
  });
  assertSixPlayerLineup(game(["1", "2", "3", "4", "5", "6"]), 0);
  assert.throws(
    () => assertSixPlayerLineup(game(["1", "2", "3", "4", "5", null]), 0),
    /5 starting players/,
  );
  assert.throws(() => assertSixPlayerLineup(game([]), 1), /no set 1 lineup/);
});
