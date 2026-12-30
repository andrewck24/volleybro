import {
  fromLineupDraft,
  getSetLineup,
  toLineupDraft,
} from "@/lib/features/game/helpers/queries/set-lineup.helper";
import { getSetOptions } from "@/lib/features/game/helpers/queries/set-options.helper";
import {
  getTeamNames,
  type TeamNames,
} from "@/lib/features/game/helpers/queries/team-names.helper";
import { getTeamsStats } from "@/lib/features/game/helpers/queries/team-stats.helper";

import {
  describeResultChange,
  getSetScores,
  isSetRecordable,
  matchStateOf,
  resultLabel,
  formatOf,
  WINNER_LABELS,
  withKnownEntries,
  withFormat,
  withTargetScore,
  type ResultCard,
  type ResultChange,
  type Format,
} from "@/lib/features/game/helpers/game-settings.helper";
import {
  resultDestination,
  type ResultDestination,
  type ResultPage,
} from "@/lib/features/game/helpers/result-destination.helper";
import {
  applyEntry,
  deriveEntryPhase,
} from "@/lib/features/game/helpers/optimistic/rally.helper";
import {
  autoCauseOf,
  canClearCause,
  causesOf,
  draftOfRally,
  draftSides,
  draftWinner,
  isDraftSubmittable,
  otherSide,
  preselectedCauseOf,
  playerlessCausesOf,
  rallyOfDraft,
} from "@/lib/features/game/helpers/rally-draft.helper";
import { applySubstitution } from "@/lib/features/game/helpers/optimistic/substitution.helper";

export {
  applyEntry,
  applySubstitution,
  deriveEntryPhase,
  describeResultChange,
  autoCauseOf,
  canClearCause,
  causesOf,
  draftOfRally,
  draftSides,
  draftWinner,
  isDraftSubmittable,
  otherSide,
  preselectedCauseOf,
  playerlessCausesOf,
  rallyOfDraft,
  getSetScores,
  isSetRecordable,
  resultDestination,
  matchStateOf,
  resultLabel,
  WINNER_LABELS,
  fromLineupDraft,
  getSetLineup,
  toLineupDraft,
  getSetOptions,
  getTeamNames,
  getTeamsStats,
  formatOf,
  withKnownEntries,
  withFormat,
  withTargetScore,
  type ResultCard,
  type ResultChange,
  type ResultDestination,
  type ResultPage,
  type Format,
  type TeamNames,
};
