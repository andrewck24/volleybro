import {
  EntryType,
  type EntryContent,
  type SetLineup,
  type SetLineups,
} from "@/entities/game";
import { Position } from "@/entities/team";

export const lineup = (): SetLineup => ({
  options: { liberoReplaceMode: 0, liberoReplacePosition: Position.NONE },
  starting: ["a", "b", "c", "d", "e", "f"].map((id) => ({
    gamePlayerId: id,
    position: Position.OH,
  })),
  liberos: [{ gamePlayerId: "l", position: Position.L }],
  substitutes: [{ gamePlayerId: "x" }, { gamePlayerId: "y" }],
});

export const sub = (seq: number, out: string, into: string): EntryContent => ({
  type: EntryType.SUBSTITUTION,
  id: `sub-${seq}`,
  seq,
  team: "home",
  players: { in: into, out },
});

export const onCourt = (l: SetLineups) =>
  l.home.starting.map((p) => p.gamePlayerId);
