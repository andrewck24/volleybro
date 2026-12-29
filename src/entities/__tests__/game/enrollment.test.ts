import { GameReason } from "@/entities/errors";
import { enrollTeam } from "@/entities/game";
import { Position } from "@/entities/team";

const options = {
  liberoReplaceMode: 0 as const,
  liberoReplacePosition: Position.NONE as const,
};

describe("enrollTeam", () => {
  it("gives each player an id of the match and points the lineup at it", () => {
    const ids = ["g1", "g2", "g3"];

    expect(
      enrollTeam(
        {
          name: "Home",
          players: [
            { playerId: "t1", name: "One", number: 1 },
            { playerId: "t2", number: 2 },
            { number: 3 },
          ],
          lineup: {
            options,
            starting: [{ id: "t2", position: Position.S }, { id: null }],
            liberos: [{ id: "t1", sub: { id: null, entryIndex: {} } }],
            substitutes: [],
          },
        },
        () => ids.shift()!,
      ),
    ).toStrictEqual({
      name: "Home",
      players: [
        { id: "g1", playerId: "t1", name: "One", number: 1 },
        { id: "g2", playerId: "t2", number: 2 },
        { id: "g3", number: 3 },
      ],
      lineup: {
        options,
        starting: [
          { gamePlayerId: "g2", position: Position.S },
          { gamePlayerId: null },
        ],
        liberos: [{ gamePlayerId: "g1" }],
        substitutes: [],
      },
    });
  });

  it("refuses a lineup that names a player who is not in the match", () => {
    expect(() =>
      enrollTeam(
        {
          name: "Home",
          players: [{ playerId: "t1", number: 1 }, { number: 2 }],
          lineup: {
            options,
            starting: [],
            liberos: [],
            substitutes: [{ id: "t9" }],
          },
        },
        () => "g",
      ),
    ).toThrow(expect.objectContaining({ reason: GameReason.STALE_LINEUP }));
  });
});
