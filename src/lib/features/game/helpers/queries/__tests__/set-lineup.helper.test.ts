import { Position } from "@/entities/team";
import { getSetLineup } from "@/lib/features/game/helpers";
import type { GameView } from "@/lib/features/game/types";
import type { SetLineup } from "@/entities/game";

const makeLineup = (marker: string): SetLineup => ({
  options: { liberoReplaceMode: 0, liberoReplacePosition: Position.NONE },
  starting: [{ gamePlayerId: marker }],
  liberos: [],
  substitutes: [],
});

const makeGame = (
  sets: { startingLineups: { home: SetLineup } }[],
  teamLineup?: SetLineup,
): GameView =>
  ({
    sets,
    teams: { home: { lineup: teamLineup }, away: {} },
  }) as unknown as GameView;

describe("getSetLineup", () => {
  it("returns the set's own starting lineup when the set exists", () => {
    const game = makeGame([{ startingLineups: { home: makeLineup("set0") } }]);
    expect(getSetLineup(game, 0)).toEqual(makeLineup("set0"));
  });

  it("starts a new set from the starting lineup of the set before", () => {
    const game = makeGame([{ startingLineups: { home: makeLineup("set0") } }]);
    expect(getSetLineup(game, 1)).toEqual(makeLineup("set0"));
  });

  it("falls back to the team default lineup for the first set", () => {
    const game = makeGame([], makeLineup("team"));
    expect(getSetLineup(game, 0)).toEqual(makeLineup("team"));
  });

  it("returns undefined for the first set when no team lineup exists", () => {
    const game = makeGame([]);
    expect(getSetLineup(game, 0)).toBeUndefined();
  });

  it("returns undefined when game is undefined", () => {
    expect(getSetLineup(undefined, 0)).toBeUndefined();
  });
});
