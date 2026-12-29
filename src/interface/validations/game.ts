import type { ICreateGameInput } from "@/applications/usecases/game/create-game.usecase";
import type { IChangeMatchResultInput } from "@/applications/usecases/game/change-match-result.usecase";
import type { IChangeSetResultInput } from "@/applications/usecases/game/change-set-result.usecase";
import type { IChangeFormatInput } from "@/applications/usecases/game/change-format.usecase";
import type { IChangeTargetScoreInput } from "@/applications/usecases/game/change-target-score.usecase";
import type { ICreateSetInput } from "@/applications/usecases/game/create-set.usecase";
import type { IRecordEntriesInput } from "@/applications/usecases/game/record-entries.usecase";
import type { IUpdateSetInput } from "@/applications/usecases/game/update-set.usecase";
import {
  MatchCategory,
  MatchDivision,
  EntryType,
  MatchPhase,
  type MatchInfoChange,
  MAX_TARGET_SCORE,
  MIN_TARGET_SCORE,
  MoveType,
  scoringMoves,
} from "@/entities/game";
import { Position } from "@/entities/team";
import {
  nullableObjectId,
  objectId,
  rallyPlayerId,
} from "@/interface/validations/object-id";
import {
  LineupOptionsSchema,
  LineupSchema,
} from "@/interface/validations/team";
import { TeamNicknameSchema } from "@/shared/team-nickname";
import { z } from "zod";

const EnrollingPlayerSchema = z
  .object({
    playerId: objectId.optional(),
    name: z.string().min(1).optional(),
    number: z.number().int(),
  })
  .strict();

const SetLineupPlayerSchema = z
  .object({
    gamePlayerId: nullableObjectId,
    position: z.nativeEnum(Position).optional(),
  })
  .strict();

const SetLineupSchema = z
  .object({
    options: LineupOptionsSchema,
    starting: z.array(SetLineupPlayerSchema),
    liberos: z.array(SetLineupPlayerSchema),
    substitutes: z.array(SetLineupPlayerSchema),
  })
  .strict();

const StaffSchema = z
  .object({
    id: objectId,
    name: z.string().min(1),
    number: z.number().int(),
    position: z.enum(["", "C", "AC", "T", "M"]),
  })
  .strict();

const GameTeamNameSchema = z.string().max(20);

const HomeTeamSchema = z
  .object({
    id: objectId.optional(),
    name: GameTeamNameSchema,
    nickname: TeamNicknameSchema.optional(),
    players: z.array(EnrollingPlayerSchema),
    staffs: z.array(StaffSchema).optional(),
    lineup: LineupSchema.optional(),
  })
  .strict();

const AwayTeamSchema = HomeTeamSchema.extend({
  players: z.array(EnrollingPlayerSchema).optional(),
});

const TargetScoreSchema = z
  .number()
  .int()
  .min(MIN_TARGET_SCORE)
  .max(MAX_TARGET_SCORE);

const MatchWinnerSchema = z.enum(["home", "away", "draw"]);

const ExpectedMatchResultSchema = z
  .object({
    winner: MatchWinnerSchema,
    endedBy: z.enum(["score", "manual"]),
  })
  .strict()
  .nullable();

const MaxSetsSchema = z.union([
  z.literal(1),
  z.literal(3),
  z.literal(5),
  z.null(),
]);

const FormatSchema = z
  .object({
    maxSets: MaxSetsSchema,
    targetScore: TargetScoreSchema,
    decidingSetTargetScore: TargetScoreSchema,
  })
  .strict();

const MatchInfoSchema = z
  .object({
    id: objectId.optional(),
    name: z.string().optional(),
    number: z.number().int().optional(),
    phase: z.nativeEnum(MatchPhase).optional(),
    division: z.nativeEnum(MatchDivision).optional(),
    category: z.nativeEnum(MatchCategory).optional(),
    format: FormatSchema,
    location: z
      .object({
        city: z.string().optional(),
        hall: z.string().optional(),
      })
      .strict()
      .optional(),
    time: z
      .object({
        date: z.iso
          .datetime()
          .transform((v) => new Date(v))
          .optional(),
        start: z.string().optional(),
        end: z.string().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const CreateGameSchema = z
  .object({
    info: MatchInfoSchema,
    teams: z
      .object({
        home: HomeTeamSchema,
        away: AwayTeamSchema,
      })
      .strict(),
  })
  .strict() satisfies z.ZodType<ICreateGameInput["data"]>;

export const MatchInfoChangeSchema = z
  .object({
    homeName: GameTeamNameSchema.optional(),
    homeNickname: TeamNicknameSchema.optional(),
    awayName: GameTeamNameSchema.optional(),
    awayNickname: TeamNicknameSchema.optional(),
    name: z.string().optional(),
    date: z.iso.datetime().nullable().optional(),
    number: z.number().int().nullable().optional(),
    phase: z.nativeEnum(MatchPhase).nullable().optional(),
    division: z.nativeEnum(MatchDivision).nullable().optional(),
    category: z.nativeEnum(MatchCategory).nullable().optional(),
    start: z.string().optional(),
    city: z.string().optional(),
    hall: z.string().optional(),
  })
  .strict()
  .refine(
    (change) => Object.keys(change).length > 0,
  ) satisfies z.ZodType<MatchInfoChange>;

const SetOptionsSchema = z
  .object({
    serve: z.enum(["home", "away"]),
    time: z
      .object({
        start: z.string(),
        end: z.string(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const CreateSetSchema = z
  .object({
    lineup: SetLineupSchema,
    options: SetOptionsSchema,
    targetScore: TargetScoreSchema,
    confirmed: z
      .object({
        maxSets: z.number().nullable(),
        result: ExpectedMatchResultSchema,
      })
      .strict()
      .optional(),
  })
  .strict() satisfies z.ZodType<ICreateSetInput["data"]>;

export const UpdateSetSchema = z
  .object({
    lineup: SetLineupSchema.optional(),
    options: SetOptionsSchema,
  })
  .strict() satisfies z.ZodType<IUpdateSetInput["data"]>;

export const ChangeTargetScoreSchema = z
  .object({
    expected: z.number().nullable(),
    requested: TargetScoreSchema,
  })
  .strict() satisfies z.ZodType<IChangeTargetScoreInput["data"]>;

export const ChangeFormatSchema = z
  .object({
    expected: z
      .object({
        maxSets: z.number().nullable(),
        targetScore: z.number().nullable(),
        decidingSetTargetScore: z.number(),
      })
      .strict(),
    requested: FormatSchema,
  })
  .strict() satisfies z.ZodType<IChangeFormatInput["data"]>;

const TeamSideSchema = z.enum(["home", "away"]);

const ExpectedSetResultSchema = z
  .object({
    winner: TeamSideSchema,
    endedBy: z.enum(["score", "set", "match"]),
    replaced: TeamSideSchema.optional(),
  })
  .strict()
  .nullable();

const MAX_SET_INDEX = 99;

export const ChangeSetResultSchema = z
  .object({
    expected: z
      .object({
        set: ExpectedSetResultSchema,
        match: ExpectedMatchResultSchema,
      })
      .strict(),
    requested: TeamSideSchema.nullable(),
  })
  .strict() satisfies z.ZodType<IChangeSetResultInput["data"]>;

export const ChangeMatchResultSchema = z
  .object({
    expected: z
      .object({
        sets: z.array(ExpectedSetResultSchema).max(MAX_SET_INDEX + 1),
        match: ExpectedMatchResultSchema,
      })
      .strict(),
    requested: z
      .object({
        winner: MatchWinnerSchema,
        sets: z
          .array(
            z
              .object({
                setIndex: z.number().int().min(0).max(MAX_SET_INDEX),
                winner: TeamSideSchema,
              })
              .strict(),
          )
          .max(MAX_SET_INDEX + 1),
      })
      .strict()
      .nullable(),
  })
  .strict() satisfies z.ZodType<IChangeMatchResultInput["data"]>;

const RallyDetailSchema = z
  .object({
    score: z.number(),
    type: z.nativeEnum(MoveType),
    num: z
      .number()
      .int()
      .min(0)
      .max(scoringMoves.length - 1),
    player: z
      .object({
        id: rallyPlayerId,
        zone: z.number().int(),
      })
      .strict()
      .optional(),
  })
  .strict();

const actionTime = z.iso.datetime().transform((value) => new Date(value));

const RallyEntrySchema = z
  .object({
    type: z.literal(EntryType.RALLY),
    id: z.string().min(1),
    seq: z.number().int(),
    at: actionTime,
    win: z.boolean(),
    home: RallyDetailSchema,
    away: RallyDetailSchema,
  })
  .strict();

const SubstitutionEntrySchema = z
  .object({
    type: z.literal(EntryType.SUBSTITUTION),
    id: z.string().min(1),
    seq: z.number().int(),
    at: actionTime,
    team: TeamSideSchema,
    players: z
      .object({
        in: objectId,
        out: objectId,
      })
      .strict(),
  })
  .strict();

const MAX_ENTRY_BATCH_SIZE = 500;

export const RecordEntriesSchema = z
  .array(
    z.discriminatedUnion("type", [RallyEntrySchema, SubstitutionEntrySchema]),
  )
  .max(MAX_ENTRY_BATCH_SIZE) satisfies z.ZodType<IRecordEntriesInput["data"]>;

const queryNonNegativeInt = z
  .string()
  .regex(/^\d+$/)
  .transform((v) => Number(v));

export const GameSummariesQuerySchema = z.object({
  lm: queryNonNegativeInt.pipe(z.number().min(1).max(50)).default(10),
});

export const SetIndexQuerySchema = z.object({
  si: queryNonNegativeInt.pipe(z.number().max(MAX_SET_INDEX)).default(0),
});
