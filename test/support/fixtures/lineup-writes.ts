import { EntryType, type SetLineup } from "@/entities/game";
import { replayLineups } from "@/entities/game/lineups";
import { Position } from "@/entities/team";
import type { EntryContent } from "./entries";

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

type LineupSet = {
  startingLineups: Parameters<typeof replayLineups>[0];
  entries: Parameters<typeof replayLineups>[1];
};

export const currentLineups = ({ startingLineups, entries }: LineupSet) =>
  replayLineups(startingLineups, entries).lineups;

export const onCourt = (set: LineupSet) =>
  currentLineups(set).home.starting.map((p) => p.gamePlayerId);
