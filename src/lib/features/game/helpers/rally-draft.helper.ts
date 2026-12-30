import {
  isAllowedRally,
  pointsBeside,
  preselectedBeside,
  faultsBeside,
  causesWithoutPlayer,
  isPointAction,
  winnerOf,
  type CourtRow,
  type Rally,
  type RallySides,
  type ScoringAction,
  type TeamSide,
  scoringActionsAt,
} from "@/entities/game";
import type { ReduxEntryDraft, SideAction } from "@/lib/features/game/types";

type RallyDraft = Pick<
  ReduxEntryDraft,
  "player" | "loser" | "choice" | "cause"
>;

export const otherSide = (side: TeamSide): TeamSide =>
  side === "home" ? "away" : "home";

export const causesOf = (action: ScoringAction): SideAction[] => {
  if (isPointAction(action))
    return faultsBeside(action).map((fault) => ({
      side: "away",
      action: fault,
    }));
  return [
    ...pointsBeside(action).map((point): SideAction => ({
      side: "away",
      action: point,
    })),
    { side: "home", action },
  ];
};

export const playerlessCausesOf = (loser: TeamSide): SideAction[] =>
  causesWithoutPlayer(loser).map((action) => ({
    side: isPointAction(action) ? "away" : loser,
    action,
  }));

export const autoCauseOf = (action: ScoringAction): SideAction | null => {
  const causes = causesOf(action);
  return !isPointAction(action) && causes.length === 1 ? causes[0]! : null;
};

export const preselectedCauseOf = (action: ScoringAction): SideAction | null =>
  causesOf(action).find(
    (cause) => cause.action === preselectedBeside(action),
  ) ?? null;

export const canClearCause = ({ choice }: RallyDraft): boolean =>
  choice !== null && !autoCauseOf(choice);

export const draftSides = ({ player, choice, cause }: RallyDraft) => {
  const sides: RallySides = {};
  if (choice) {
    sides.home = {
      action: choice,
      ...(player && { gamePlayerId: player.id }),
    };
    if (cause?.side === "away") sides.away = { action: cause.action };
  } else if (cause) {
    sides[cause.side] = { action: cause.action };
  }
  return sides;
};

export const draftWinner = (draft: RallyDraft): TeamSide | null => {
  if (draft.choice || draft.cause) return winnerOf(draftSides(draft));
  return draft.loser && otherSide(draft.loser);
};

export const isDraftSubmittable = ({ choice, cause }: RallyDraft): boolean =>
  cause !== null || (choice !== null && isPointAction(choice));

export const rallyOfDraft = (draft: RallyDraft): Rally | null => {
  const sides = draftSides(draft);
  return isDraftSubmittable(draft) && isAllowedRally(sides) ? sides : null;
};

const rowOffering = (action: ScoringAction, row: CourtRow): CourtRow =>
  scoringActionsAt(row).includes(action)
    ? row
    : row === "front"
      ? "back"
      : "front";

export const draftOfRally = (
  sides: RallySides,
  row: CourtRow = "front",
): RallyDraft => {
  const { home, away } = sides;
  const ours: SideAction | null = home
    ? { side: "home", action: home.action }
    : null;
  const theirs: SideAction | null = away
    ? { side: "away", action: away.action }
    : null;

  if (home?.gamePlayerId === undefined)
    return {
      player: null,
      loser: otherSide(winnerOf(sides)),
      choice: null,
      cause: ours ?? theirs,
    };

  return {
    player: { id: home.gamePlayerId, row: rowOffering(home.action, row) },
    loser: null,
    choice: home.action,
    cause: theirs ?? (isPointAction(home.action) ? null : ours),
  };
};
