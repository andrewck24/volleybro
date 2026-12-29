import { isRally, winnerOf } from "./rallies";
import { FAULT_ACTIONS, isPointAction, POINT_ACTIONS } from "./scoring-actions";
import {
  EntryType,
  type DerivableEntry,
  type ScoringAction,
  type TeamSide,
} from "./types";

type ActionCounts = Record<ScoringAction, number>;

export type TeamStats = {
  actions: ActionCounts;
  opponentError: number;
  unrecordedFault: number;
  rotation: number;
  timeout: number;
  substitution: number;
  challenge: number;
};

const noActions = () =>
  Object.fromEntries(
    [...POINT_ACTIONS, ...FAULT_ACTIONS].map((action) => [action, 0]),
  ) as ActionCounts;

export const emptyTeamStats = (): TeamStats => ({
  actions: noActions(),
  opponentError: 0,
  unrecordedFault: 0,
  rotation: 0,
  timeout: 0,
  substitution: 0,
  challenge: 0,
});

type DerivedSetStats = {
  home: TeamStats;
  away: TeamStats;
  players: Record<string, ActionCounts>;
};

export function deriveSetStats(
  entries: readonly DerivableEntry[] | undefined,
  set: { options: { serve: TeamSide } },
): DerivedSetStats {
  const stats = { home: emptyTeamStats(), away: emptyTeamStats() };
  const players: Record<string, ActionCounts> = {};
  let serving = set.options.serve;

  for (const entry of entries ?? []) {
    if (isRally(entry)) {
      const winner = winnerOf(entry);
      const loser = winner === "home" ? "away" : "home";

      for (const side of ["home", "away"] as const) {
        const done = entry[side];
        if (done) stats[side].actions[done.action] += 1;
      }
      if (!isPointAction(entry[winner]?.action))
        stats[winner].opponentError += 1;
      if (!entry[loser]) stats[loser].unrecordedFault += 1;

      const ours = entry.home;
      if (ours?.gamePlayerId)
        (players[ours.gamePlayerId] ??= noActions())[ours.action] += 1;

      if (winner === "home" && serving === "away") stats.home.rotation += 1;
      serving = winner;
      continue;
    }

    const team = stats[entry.team ?? "home"];
    if (entry.type === EntryType.SUBSTITUTION) team.substitution += 1;
    else if (entry.type === EntryType.TIMEOUT) team.timeout += 1;
    else if (entry.type === EntryType.CHALLENGE) team.challenge += 1;
  }

  return { ...stats, players };
}
