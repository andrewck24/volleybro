import { seqAt } from "@/lib/features/game/helpers/queries/entry-seq.helper";
import { getPreviousScores } from "@/lib/features/game/helpers/queries/previous-scores.helper";
import { getSetLineup } from "@/lib/features/game/helpers/queries/set-lineup.helper";
import { getSetOptions } from "@/lib/features/game/helpers/queries/set-options.helper";
import {
  getTeamNames,
  type TeamNames,
} from "@/lib/features/game/helpers/queries/team-names.helper";
import { getTeamsStats } from "@/lib/features/game/helpers/queries/team-stats.helper";

import {
  describeResultChange,
  getSetScores,
  matchStateOf,
  resultLabel,
  scoringOf,
  WINNER_LABELS,
  withKnownEntries,
  withScoring,
  withTargetScore,
  type ResultCard,
  type ResultChange,
  type Scoring,
} from "@/lib/features/game/helpers/game-settings.helper";
import {
  applyEntry,
  deriveEntryPhase,
} from "@/lib/features/game/helpers/optimistic/rally.helper";
import { applySubstitution } from "@/lib/features/game/helpers/optimistic/substitution.helper";

export {
  applyEntry,
  applySubstitution,
  deriveEntryPhase,
  describeResultChange,
  getPreviousScores,
  getSetScores,
  matchStateOf,
  resultLabel,
  WINNER_LABELS,
  seqAt,
  getSetLineup,
  getSetOptions,
  getTeamNames,
  getTeamsStats,
  scoringOf,
  withKnownEntries,
  withScoring,
  withTargetScore,
  type ResultCard,
  type ResultChange,
  type Scoring,
  type TeamNames,
};
