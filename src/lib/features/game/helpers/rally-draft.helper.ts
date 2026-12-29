import {
  isAllowedRally,
  pointsBeside,
  faultsBeside,
  isPointAction,
  type CourtRow,
  type Rally,
  type RallySides,
  type ScoringAction,
  scoringActionsAt,
} from "@/entities/game";
import type { ReduxEntryDraft, SideAction } from "@/lib/features/game/types";

type RallyDraft = Pick<ReduxEntryDraft, "player" | "choice" | "cause">;

export const causesOf = ({ side, action }: SideAction): SideAction[] => {
  if (side === "away") return [{ side, action }];
  if (isPointAction(action))
    return faultsBeside(action).map((fault) => ({
      side: "away",
      action: fault,
    }));
  const fault = action === "reception-fault" ? "rotation-fault" : action;
  return [
    ...pointsBeside(action).map((point): SideAction => ({
      side: "away",
      action: point,
    })),
    { side, action: fault },
  ];
};

export const draftSides = ({ player, choice, cause }: RallyDraft) => {
  const ours = [cause, choice].find((chosen) => chosen?.side === "home");
  const theirs = [cause, choice].find((chosen) => chosen?.side === "away");
  const isPlayerless = ours?.action === "rotation-fault";
  const sides: RallySides = {
    ...(ours && {
      home: {
        action: ours.action,
        ...(player && !isPlayerless && { gamePlayerId: player.id }),
      },
    }),
    ...(theirs && { away: { action: theirs.action } }),
  };
  return sides;
};

export const isDraftSubmittable = ({ cause }: RallyDraft): boolean =>
  cause !== null;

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
  { home, away }: RallySides,
  row: CourtRow = "front",
): RallyDraft => {
  const ours: SideAction | null = home
    ? { side: "home", action: home.action }
    : null;
  const theirs: SideAction | null = away
    ? { side: "away", action: away.action }
    : null;
  return {
    player:
      home?.gamePlayerId === undefined
        ? null
        : { id: home.gamePlayerId, row: rowOffering(home.action, row) },
    choice: ours ?? theirs,
    cause: theirs ?? (isPointAction(home?.action) ? null : ours),
  };
};
