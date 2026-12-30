import type { CourtRow } from "./lineups";
import type { FaultAction, PointAction, ScoringAction } from "./types";

export const POINT_ACTIONS: readonly PointAction[] = [
  "serve-point",
  "block-point",
  "attack-point",
];

export const FAULT_ACTIONS: readonly FaultAction[] = [
  "serve-fault",
  "block-fault",
  "attack-fault",
  "reception-fault",
  "defense-fault",
  "setting-fault",
  "rotation-fault",
  "penalty",
];

export const ACTION_TEXT: Record<ScoringAction, string> = {
  "serve-point": "發球",
  "block-point": "攔網",
  "attack-point": "攻擊",
  "serve-fault": "發球",
  "block-fault": "攔網",
  "attack-fault": "攻擊",
  "reception-fault": "接發",
  "defense-fault": "防守",
  "setting-fault": "二傳",
  "rotation-fault": "輪轉",
  penalty: "判罰",
};

const FAULTS_BESIDE: Record<PointAction, readonly FaultAction[]> = {
  "serve-point": ["reception-fault"],
  "block-point": ["attack-fault"],
  "attack-point": ["block-fault", "defense-fault"],
};

const PRESELECTED_BESIDE: Partial<Record<ScoringAction, ScoringAction>> = {
  "serve-point": "reception-fault",
  "block-point": "attack-fault",
  "attack-point": "defense-fault",
  "attack-fault": "attack-fault",
  "reception-fault": "serve-point",
  "block-fault": "attack-point",
  "defense-fault": "attack-point",
};

export const preselectedBeside = (
  action: ScoringAction,
): ScoringAction | undefined => PRESELECTED_BESIDE[action];

export const isPointAction = (
  action: ScoringAction | undefined,
): action is PointAction =>
  (POINT_ACTIONS as readonly (ScoringAction | undefined)[]).includes(action);

export const faultsBeside = (point: PointAction): readonly FaultAction[] =>
  FAULTS_BESIDE[point];

export const pointsBeside = (fault: ScoringAction): PointAction[] =>
  POINT_ACTIONS.filter((point) =>
    (FAULTS_BESIDE[point] as readonly ScoringAction[]).includes(fault),
  );

const EITHER_ROW: readonly ScoringAction[] = [
  "attack-point",
  "attack-fault",
  "reception-fault",
  "defense-fault",
  "setting-fault",
];

export const scoringActionsAt = (row: CourtRow): readonly ScoringAction[] =>
  row === "back"
    ? ["serve-point", "serve-fault", ...EITHER_ROW]
    : ["block-point", "block-fault", ...EITHER_ROW];

export const OPPONENT_FAULTS: readonly FaultAction[] = [
  "serve-fault",
  "block-fault",
  "attack-fault",
  "defense-fault",
  "setting-fault",
  "rotation-fault",
];
