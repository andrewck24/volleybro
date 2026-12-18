import assert from "node:assert/strict";
import test from "node:test";

import { assertSixPlayerLineup } from "../capture/checks.ts";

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
