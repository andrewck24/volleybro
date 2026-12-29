import { Position } from "@/entities/team";
import {
  fromLineupDraft,
  getSetLineup,
  toLineupDraft,
} from "@/lib/features/game/helpers";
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

describe("a lineup edited as a draft", () => {
  it("comes back with the same starters, liberos and substitutes", () => {
    const lineup = (): SetLineup => ({
      options: { liberoReplaceMode: 1, liberoReplacePosition: Position.MB },
      starting: [
        { gamePlayerId: "p1", position: Position.S },
        { gamePlayerId: null, position: Position.OH },
      ],
      liberos: [{ gamePlayerId: "p2", position: Position.L }],
      substitutes: [
        { gamePlayerId: "p3", position: Position.OP },
        { gamePlayerId: "p4", position: Position.MB },
      ],
    });

    expect(fromLineupDraft(toLineupDraft(lineup()))).toEqual(lineup());
  });
});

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
