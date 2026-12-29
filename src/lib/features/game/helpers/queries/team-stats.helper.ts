import {
  deriveSetStats,
  emptyTeamStats,
  type ScoringAction,
  type TeamStats,
} from "@/entities/game";
import type { GameView, ITeamsStats } from "@/lib/features/game/types";

const addTeamStats = (a: TeamStats, b: TeamStats): TeamStats => {
  const actions = { ...a.actions };
  for (const action of Object.keys(actions) as ScoringAction[])
    actions[action] += b.actions[action];
  return {
    actions,
    opponentError: a.opponentError + b.opponentError,
    unrecordedFault: a.unrecordedFault + b.unrecordedFault,
    rotation: a.rotation + b.rotation,
    timeout: a.timeout + b.timeout,
    substitution: a.substitution + b.substitution,
    challenge: a.challenge + b.challenge,
  };
};

export const getTeamsStats = (
  game: Pick<GameView, "sets">,
  setIndex: number,
): ITeamsStats => {
  if (setIndex !== -1) {
    const set = game.sets[setIndex];
    const derived = deriveSetStats(set?.entries, {
      options: set?.options ?? { serve: "home" },
    });
    return { home: derived.home, away: derived.away };
  }

  return game.sets.reduce<ITeamsStats>(
    (totals, set) => {
      const derived = deriveSetStats(set.entries, { options: set.options });
      return {
        home: addTeamStats(totals.home, derived.home),
        away: addTeamStats(totals.away, derived.away),
      };
    },
    { home: emptyTeamStats(), away: emptyTeamStats() },
  );
};
