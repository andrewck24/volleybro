import {
  EntryType,
  MAX_TARGET_SCORE,
  MatchCategory,
  MatchDivision,
  MatchPhase,
  MIN_TARGET_SCORE,
  MoveType,
  type EntryIdentity,
  type EntryRecord,
  type MatchResult,
  type SetResult,
} from "@/entities/game";
import type { AppErrorCode } from "@/entities/errors";
import { Position as TeamPosition } from "@/entities/team";
import { TeamNicknameSchema } from "@/shared/team-nickname";
import type { LineupList } from "@/lib/features/team/types";
import { z } from "zod";

const StatEntryResponseSchema = z.object({
  success: z.number(),
  error: z.number(),
});

const PlayerStatsResponseSchema = z.object({
  [MoveType.SERVING]: StatEntryResponseSchema,
  [MoveType.BLOCKING]: StatEntryResponseSchema,
  [MoveType.ATTACK]: StatEntryResponseSchema,
  [MoveType.RECEPTION]: StatEntryResponseSchema,
  [MoveType.DEFENSE]: StatEntryResponseSchema,
  [MoveType.SETTING]: StatEntryResponseSchema,
});

const TeamStatsResponseSchema = PlayerStatsResponseSchema.extend({
  [MoveType.UNFORCED]: StatEntryResponseSchema,
  rotation: z.number(),
  timeout: z.number(),
  substitution: z.number(),
  challenge: z.number(),
});

const GamePlayerResponseSchema = z.object({
  id: z.string(),
  playerId: z.string().optional(),
  name: z.string().optional(),
  number: z.number(),
});

const StaffResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  number: z.number(),
  position: z.enum(["", "C", "AC", "T", "M"]),
});

const SetLineupPlayerResponseSchema = z.object({
  gamePlayerId: z.string().nullable(),
  position: z.nativeEnum(TeamPosition).optional(),
});

const CurrentLineupPlayerResponseSchema = SetLineupPlayerResponseSchema.extend({
  sub: z
    .object({
      gamePlayerId: z.string().nullable(),
      entryIndex: z.object({
        in: z.number().optional(),
        out: z.number().optional(),
      }),
    })
    .optional(),
});

const LineupOptionsResponseSchema = z.object({
  liberoReplaceMode: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  liberoReplacePosition: z.enum([
    TeamPosition.NONE,
    TeamPosition.OH,
    TeamPosition.MB,
    TeamPosition.OP,
  ]),
});

const SetLineupResponseSchema = z.object({
  options: LineupOptionsResponseSchema,
  starting: z.array(SetLineupPlayerResponseSchema),
  liberos: z.array(SetLineupPlayerResponseSchema),
  substitutes: z.array(SetLineupPlayerResponseSchema),
});

const CurrentLineupResponseSchema = z.object({
  options: LineupOptionsResponseSchema,
  starting: z.array(CurrentLineupPlayerResponseSchema),
  liberos: z.array(CurrentLineupPlayerResponseSchema),
  substitutes: z.array(CurrentLineupPlayerResponseSchema),
});

const GameTeamResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  nickname: z.string().optional(),
  players: z.array(GamePlayerResponseSchema),
  staffs: z.array(StaffResponseSchema),
  lineup: SetLineupResponseSchema.optional(),
});

const MatchResponseSchema = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
  number: z.number().optional(),
  phase: z.nativeEnum(MatchPhase).optional(),
  division: z.nativeEnum(MatchDivision).optional(),
  category: z.nativeEnum(MatchCategory).optional(),
  format: z.object({
    maxSets: z.number().nullable(),
    targetScore: z.number().optional(),
    decidingSetTargetScore: z.number(),
  }),
  location: z
    .object({
      city: z.string().optional(),
      hall: z.string().optional(),
    })
    .optional(),
  time: z
    .object({
      date: z.coerce.date().optional(),
      start: z.string().optional(),
      end: z.string().optional(),
    })
    .optional(),
});

const RallyPlayerResponseSchema = z.object({
  id: z.string().nullable(),
  zone: z.number(),
});

const RallyDetailResponseSchema = z.object({
  score: z.number(),
  type: z.nativeEnum(MoveType),
  num: z.number(),
  player: RallyPlayerResponseSchema.optional(),
});

const RallyResponseSchema = z.object({
  win: z.boolean(),
  home: RallyDetailResponseSchema,
  away: RallyDetailResponseSchema,
});

const SubstitutionResponseSchema = z.object({
  team: z.enum(["home", "away"]),
  players: z.object({
    in: z.string(),
    out: z.string(),
  }),
});

const TimeoutResponseSchema = z.object({
  team: z.enum(["home", "away"]),
});

const ChallengeResponseSchema = z.object({
  team: z.enum(["home", "away"]),
  challengeType: z.string(),
  success: z.boolean(),
});

const EntryIdentityResponseSchema = z.object({
  id: z.string(),
  seq: z.number(),
}) satisfies z.ZodType<EntryIdentity>;

type EntryResponseRecord = Omit<
  Partial<EntryRecord>,
  "recordedAt" | "editedAt"
> & {
  recordedAt?: string;
  editedAt?: string;
};

const EntryRecordResponseSchema = z.object({
  recordedBy: z.string().optional(),
  recordedAt: z.string().optional(),
  editedBy: z.string().optional(),
  editedAt: z.string().optional(),
}) satisfies z.ZodType<EntryResponseRecord>;

const EntryResponseSchema = z.discriminatedUnion("type", [
  z
    .object({ type: z.literal(EntryType.RALLY) })
    .merge(EntryIdentityResponseSchema)
    .merge(EntryRecordResponseSchema)
    .merge(RallyResponseSchema),
  z
    .object({ type: z.literal(EntryType.SUBSTITUTION) })
    .merge(EntryIdentityResponseSchema)
    .merge(EntryRecordResponseSchema)
    .merge(SubstitutionResponseSchema),
  z
    .object({ type: z.literal(EntryType.TIMEOUT) })
    .merge(EntryIdentityResponseSchema)
    .merge(EntryRecordResponseSchema)
    .merge(TimeoutResponseSchema),
  z
    .object({ type: z.literal(EntryType.CHALLENGE) })
    .merge(EntryIdentityResponseSchema)
    .merge(EntryRecordResponseSchema)
    .merge(ChallengeResponseSchema),
]);

const SetResultResponseSchema = z.object({
  winner: z.enum(["home", "away"]),
  endedBy: z.enum(["score", "set", "match"]),
  replaced: z.enum(["home", "away"]).optional(),
}) satisfies z.ZodType<SetResult>;

const MatchResultResponseSchema = z.object({
  winner: z.enum(["home", "away", "draw"]),
  endedBy: z.enum(["score", "manual"]),
}) satisfies z.ZodType<MatchResult>;

const SetResponseSchema = z.object({
  result: SetResultResponseSchema.nullable(),
  targetScore: z.number().optional(),
  startingLineups: z.object({
    home: SetLineupResponseSchema,
    away: SetLineupResponseSchema.optional(),
  }),
  lineups: z.object({
    home: CurrentLineupResponseSchema,
    away: CurrentLineupResponseSchema.optional(),
  }),
  options: z.object({
    serve: z.enum(["home", "away"]),
    time: z
      .object({
        start: z.string(),
        end: z.string(),
      })
      .optional(),
  }),
  entries: z.array(EntryResponseSchema),
});

const GameSummaryTeamResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  nickname: z.string().optional(),
  sets: z.number(),
  scores: z.array(z.number().nullable()),
});

const GameSummaryResponseSchema = z.object({
  id: z.string(),
  result: MatchResultResponseSchema.nullable(),
  isEarly: z.boolean(),
  info: MatchResponseSchema,
  teams: z.object({
    home: GameSummaryTeamResponseSchema,
    away: GameSummaryTeamResponseSchema,
  }),
});

const GameResponseSchema = z.object({
  id: z.string(),
  result: MatchResultResponseSchema.nullable(),
  teamId: z.string(),
  info: MatchResponseSchema,
  teams: z.object({
    home: GameTeamResponseSchema,
    away: GameTeamResponseSchema,
  }),
  sets: z.array(SetResponseSchema),
});

export type MatchView = z.infer<typeof MatchResponseSchema>;
export type GamePlayerView = z.infer<typeof GamePlayerResponseSchema>;
export type TeamStatsView = z.infer<typeof TeamStatsResponseSchema>;
type RallyDetailView = z.infer<typeof RallyDetailResponseSchema>;
export type RallyView = z.infer<typeof RallyResponseSchema>;
export type SubstitutionView = z.infer<typeof SubstitutionResponseSchema>;
type TimeoutView = z.infer<typeof TimeoutResponseSchema>;
type ChallengeView = z.infer<typeof ChallengeResponseSchema>;
export type EntryView = z.infer<typeof EntryResponseSchema>;

export type EntryWriteResponse = {
  entries: EntryView[];
  setCompletionConfirmed?: boolean;
};

export type GameView = z.infer<typeof GameResponseSchema>;
export type SetView = z.infer<typeof SetResponseSchema>;
export type GameSummaryView = z.infer<typeof GameSummaryResponseSchema>;

const targetScoreMessage = `請輸入 ${MIN_TARGET_SCORE} 到 ${MAX_TARGET_SCORE} 的整數。`;
export const TargetScoreFieldSchema = z.coerce
  .number(targetScoreMessage)
  .int(targetScoreMessage)
  .min(MIN_TARGET_SCORE, targetScoreMessage)
  .max(MAX_TARGET_SCORE, targetScoreMessage);

export const MatchInfoFormSchema = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
  teams: z.object({
    home: z.object({
      name: z.string(),
      nickname: TeamNicknameSchema.optional(),
    }),
    away: z.object({
      name: z.string(),
      nickname: TeamNicknameSchema.optional(),
    }),
  }),
  number: z.coerce.number().int().optional(),
  phase: z.nativeEnum(MatchPhase).optional(),
  division: z.nativeEnum(MatchDivision).optional(),
  category: z.nativeEnum(MatchCategory).optional(),
  format: z.object({
    maxSets: z.union([z.literal(1), z.literal(3), z.literal(5), z.null()]),
    targetScore: TargetScoreFieldSchema,
    decidingSetTargetScore: TargetScoreFieldSchema,
  }),
  location: z
    .object({
      city: z.string().optional(),
      hall: z.string().optional(),
    })
    .optional(),
  time: z
    .object({
      date: z.date().optional(),
      start: z.string().optional(),
      end: z.string().optional(),
    })
    .optional(),
});

export type TMatchInfoForm = z.infer<typeof MatchInfoFormSchema>;

export const SetOptionsFormSchema = z.object({
  serve: z.enum(["home", "away"]),
  time: z
    .object({
      start: z.string(),
      end: z.string(),
    })
    .optional(),
});

export type SetOptionsFormValues = z.infer<typeof SetOptionsFormSchema>;

export type LineupListPlayer = {
  id: string;
  name: string;
  number: number;
  list: LineupList;
};

export type ReduxStatus = {
  scores: {
    home: number;
    away: number;
  };
  entryIndex: number;
  isServing: boolean;
  isSetInProgress: boolean;
  isSetPoint: boolean;
  panel: "home" | "away" | "substitutes";
};

type ReduxRallyDetail = Omit<RallyDetailView, "type" | "num"> & {
  type: RallyDetailView["type"] | null;
  num: RallyDetailView["num"] | null;
};

export type ReduxEntryDraft = Omit<RallyView, "win" | "home" | "away"> & {
  id: string;
  seq: number;
  win: RallyView["win"] | null;
  home: ReduxRallyDetail;
  away: ReduxRallyDetail;
  substitution?: SubstitutionView;
  timeout?: TimeoutView;
  challenge?: ChallengeView;
};

export type GameDraftMode = "general" | "editing";

type ReduxGameDraft = {
  status: ReduxStatus;
  entryDraft: ReduxEntryDraft;
};

export type ReduxGameState = {
  id: string;
  setIndex: number;
  general: ReduxGameDraft;
  editing: ReduxGameDraft & { editWriteKey: string | null };
};

export type WriteError = {
  code: AppErrorCode;
  reason: string;
  status: number;
};

export type PendingEntryContent = (
  | (RallyView & { type: EntryType.RALLY })
  | (SubstitutionView & { type: EntryType.SUBSTITUTION })
) &
  EntryIdentity & { at: string };

export type PendingSubstitution = Extract<
  PendingEntryContent,
  { team: unknown }
>;

export type PendingEntry = {
  entry: PendingEntryContent;
  gameId: string;
  setIndex: number;
  userId?: string;
  isEdit?: boolean;
  attempts: number;
  nextAttemptAt: number | null;
  lastError?: WriteError;
  firstFailedAt?: number;
};

export type PersistedPendingEntry = Pick<
  PendingEntry,
  | "entry"
  | "gameId"
  | "setIndex"
  | "userId"
  | "isEdit"
  | "lastError"
  | "firstFailedAt"
>;

export type PersistedQueue = {
  version: number;
  items: PersistedPendingEntry[];
};

export const PersistedQueueSchema = z.object({
  version: z.number(),
  items: z.array(
    z.object({
      entry: z.discriminatedUnion("type", [
        z
          .object({ type: z.literal(EntryType.RALLY) })
          .merge(EntryIdentityResponseSchema)
          .merge(RallyResponseSchema)
          .extend({ at: z.string() }),
        z
          .object({ type: z.literal(EntryType.SUBSTITUTION) })
          .merge(EntryIdentityResponseSchema)
          .merge(SubstitutionResponseSchema)
          .extend({ at: z.string() }),
      ]),
      gameId: z.string(),
      setIndex: z.number(),
      userId: z.string().optional(),
      isEdit: z.boolean().optional(),
      lastError: z
        .object({
          code: z.custom<AppErrorCode>((value) => typeof value === "string"),
          reason: z.string(),
          status: z.number(),
        })
        .optional(),
      firstFailedAt: z.number().optional(),
    }),
  ),
}) satisfies z.ZodType<PersistedQueue>;

export type PendingWritesState = {
  pending: PendingEntry[];
  storageUnavailable: boolean;
};

export interface ITeamsStats {
  home: TeamStatsView;
  away: TeamStatsView;
}
