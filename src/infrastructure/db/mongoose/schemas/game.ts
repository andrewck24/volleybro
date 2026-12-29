import {
  EntryType,
  MatchCategory,
  MatchDivision,
  MatchPhase,
  MoveType,
  type MatchResult,
  type CurrentLineups,
  type SetLineup,
  type SetLineups,
  type SetResult,
  type TeamSide,
} from "@/entities/game";
import { Position } from "@/entities/team";
import {
  entryIndexSchema,
  lineupOptionsSchema,
} from "@/infrastructure/db/mongoose/schemas/team";
import {
  Schema,
  model,
  models,
  type Document,
  type Model,
  type Types,
} from "mongoose";

interface MatchDocument extends Document {
  _id: Types.ObjectId;
  name?: string;
  number?: number;
  phase?: MatchPhase;
  division?: MatchDivision;
  category?: MatchCategory;
  format: {
    maxSets: number | null;
    targetScore?: number;
    decidingSetTargetScore: number;
  };
  location?: {
    city?: string;
    hall?: string;
  };
  time?: {
    date?: string;
    start?: string;
    end?: string;
  };
}

const matchSchema = new Schema<MatchDocument>({
  _id: { type: Schema.Types.ObjectId },
  name: { type: String },
  number: { type: Number },
  phase: {
    type: Number,
    enum: Object.values(MatchPhase).filter((v) => typeof v === "number"),
    default: MatchPhase.NONE,
  },
  division: {
    type: Number,
    enum: Object.values(MatchDivision).filter((v) => typeof v === "number"),
    default: MatchDivision.NONE,
  },
  category: {
    type: Number,
    enum: Object.values(MatchCategory).filter((v) => typeof v === "number"),
    default: MatchCategory.NONE,
  },
  format: {
    maxSets: { type: Number },
    targetScore: { type: Number },
    decidingSetTargetScore: { type: Number, required: true },
  },
  location: {
    city: { type: String },
    hall: { type: String },
  },
  time: {
    date: { type: String },
    start: { type: String },
    end: { type: String },
  },
});

interface PlayerStatsDocument extends Document {
  [MoveType.SERVING]: {
    success: number;
    error: number;
  };
  [MoveType.ATTACK]: {
    success: number;
    error: number;
  };
  [MoveType.BLOCKING]: {
    success: number;
    error: number;
  };
  [MoveType.RECEPTION]: {
    success: number;
    error: number;
  };
  [MoveType.DEFENSE]: {
    success: number;
    error: number;
  };
  [MoveType.SETTING]: {
    success: number;
    error: number;
  };
}

const playerStatsSchema = new Schema<PlayerStatsDocument>(
  {
    [MoveType.SERVING]: {
      success: { type: Number },
      error: { type: Number },
    },
    [MoveType.ATTACK]: {
      success: { type: Number },
      error: { type: Number },
    },
    [MoveType.BLOCKING]: {
      success: { type: Number },
      error: { type: Number },
    },
    [MoveType.RECEPTION]: {
      success: { type: Number },
      error: { type: Number },
    },
    [MoveType.DEFENSE]: {
      success: { type: Number },
      error: { type: Number },
    },
    [MoveType.SETTING]: {
      success: { type: Number },
      error: { type: Number },
    },
  },
  { _id: false },
);

interface PlayerDocument extends Document {
  id: Types.ObjectId;
  playerId?: Types.ObjectId;
  name?: string;
  number: number;
  stats: PlayerStatsDocument[];
}

const playerSchema = new Schema<PlayerDocument>(
  {
    id: { type: Schema.Types.ObjectId, required: true },
    playerId: { type: Schema.Types.ObjectId, ref: "Player" },
    name: { type: String },
    number: { type: Number },
    stats: [{ type: playerStatsSchema }],
  },
  { _id: false },
);

interface StaffDocument extends Document {
  playerId: Types.ObjectId | null;
  name: string;
  number: number;
  position: string;
}

const staffSchema = new Schema<StaffDocument>(
  {
    playerId: {
      type: Schema.Types.ObjectId,
      ref: "Player",
      default: null,
    },
    name: { type: String },
    number: { type: Number },
    position: { type: String, enum: ["", "C", "AC", "T", "M"], default: "" },
  },
  { _id: false },
);

interface TeamStatsDocument extends Document {
  [MoveType.SERVING]: { success: number; error: number };
  [MoveType.ATTACK]: { success: number; error: number };
  [MoveType.BLOCKING]: { success: number; error: number };
  [MoveType.RECEPTION]: { success: number; error: number };
  [MoveType.DEFENSE]: { success: number; error: number };
  [MoveType.SETTING]: { success: number; error: number };
  [MoveType.UNFORCED]: { success: number; error: number };
  rotation: number;
  timeout: number;
  substitution: number;
  challenge: number;
}

const teamStatsSchema = new Schema<TeamStatsDocument>(
  {
    [MoveType.SERVING]: { success: { type: Number }, error: { type: Number } },
    [MoveType.ATTACK]: { success: { type: Number }, error: { type: Number } },
    [MoveType.BLOCKING]: { success: { type: Number }, error: { type: Number } },
    [MoveType.RECEPTION]: {
      success: { type: Number },
      error: { type: Number },
    },
    [MoveType.DEFENSE]: { success: { type: Number }, error: { type: Number } },
    [MoveType.SETTING]: { success: { type: Number }, error: { type: Number } },
    [MoveType.UNFORCED]: {
      success: { type: Number },
      error: { type: Number },
    },
    rotation: { type: Number },
    timeout: { type: Number },
    substitution: { type: Number },
    challenge: { type: Number },
  },
  { _id: false },
);

const setLineupPlayer = {
  gamePlayerId: { type: Schema.Types.ObjectId, default: null },
  position: { type: String, enum: Position },
};

const lineupSchemaOf = (player: Schema) =>
  new Schema(
    {
      options: { type: lineupOptionsSchema },
      starting: [{ type: player }],
      liberos: [{ type: player }],
      substitutes: [{ type: player }],
    },
    { _id: false },
  );

const setLineupSchema = lineupSchemaOf(
  new Schema(setLineupPlayer, { _id: false }),
);

const currentLineupSchema = lineupSchemaOf(
  new Schema(
    {
      ...setLineupPlayer,
      sub: {
        type: new Schema(
          {
            gamePlayerId: { type: Schema.Types.ObjectId, default: null },
            entryIndex: { type: entryIndexSchema },
          },
          { _id: false },
        ),
      },
    },
    { _id: false },
  ),
);

interface TeamDocument extends Document {
  _id: Types.ObjectId;
  name: string;
  nickname?: string;
  players: PlayerDocument[];
  staffs: StaffDocument[];
  stats: TeamStatsDocument[];
  lineup?: SetLineup;
}

const teamSchema = new Schema<TeamDocument>({
  _id: {
    type: Schema.Types.ObjectId,
    ref: "Team",
  },
  name: { type: String },
  nickname: { type: String },
  players: [{ type: playerSchema }],
  staffs: [{ type: staffSchema }],
  stats: [{ type: teamStatsSchema }],
  lineup: { type: setLineupSchema },
});

interface RallyDetailDocument extends Document {
  score: number;
  type: MoveType;
  num: number;
  player: {
    playerId: Types.ObjectId | null;
    zone: number;
  };
}

const rallyDetailSchema = new Schema<RallyDetailDocument>(
  {
    score: { type: Number, required: true },
    type: {
      type: Number,
      required: true,
      enum: Object.values(MoveType).filter((v) => typeof v === "number"),
    },
    num: { type: Number, required: true },
    player: {
      playerId: { type: Schema.Types.ObjectId, ref: "Player", default: null },
      zone: { type: Number },
    },
  },
  { _id: false },
);

interface RallyDocument extends Document {
  win: boolean;
  home: RallyDetailDocument;
  away: RallyDetailDocument;
}

const rallySchema = new Schema<RallyDocument>({
  win: { type: Boolean, required: true },
  home: { type: rallyDetailSchema },
  away: { type: rallyDetailSchema },
});

const substitutionSchema = new Schema(
  {
    team: {
      type: String,
      enum: ["home", "away"],
    },
    players: {
      in: { type: Schema.Types.ObjectId },
      out: { type: Schema.Types.ObjectId },
    },
  },
  { _id: false },
);

const timeoutSchema = new Schema(
  {
    team: {
      type: String,
      enum: ["home", "away"],
    },
  },
  { _id: false },
);

const challengeSchema = new Schema(
  {
    team: {
      type: String,
      enum: ["home", "away"],
    },
    challengeType: { type: String },
    success: { type: Boolean },
  },
  { _id: false },
);

interface EntryDocument extends Document {
  id: string;
  seq: number;
  type: EntryType;
  recordedBy: Types.ObjectId;
  recordedAt: Date;
  editedBy?: Types.ObjectId;
  editedAt?: Date;
}

const entrySchema = new Schema<EntryDocument>(
  {
    id: { type: String, required: true },
    seq: { type: Number, required: true },
    type: { type: String, required: true, enum: Object.values(EntryType) },
    recordedBy: {
      type: Schema.Types.ObjectId,
      ref: "Player",
      required: true,
    },
    recordedAt: { type: Date, required: true },
    editedBy: { type: Schema.Types.ObjectId, ref: "Player" },
    editedAt: { type: Date },
  },
  { discriminatorKey: "type", _id: false },
);

const setResultSchema = new Schema(
  {
    winner: { type: String, enum: ["home", "away"], required: true },
    endedBy: { type: String, enum: ["score", "set", "match"], required: true },
    replaced: { type: String, enum: ["home", "away"] },
  },
  { _id: false },
);

const matchResultSchema = new Schema(
  {
    winner: { type: String, enum: ["home", "away", "draw"], required: true },
    endedBy: { type: String, enum: ["score", "manual"], required: true },
  },
  { _id: false },
);

interface SetDocument extends Document {
  result?: SetResult | null;
  targetScore?: number;
  startingLineups: SetLineups;
  lineups: CurrentLineups;
  options: {
    serve: TeamSide;
    time: {
      start: string;
      end: string;
    };
  };
  entries: EntryDocument[];
  ver: number;
}

const setSchema = new Schema<SetDocument>({
  result: { type: setResultSchema, default: undefined },
  targetScore: { type: Number, required: true },
  startingLineups: {
    home: { type: setLineupSchema },
    away: { type: setLineupSchema },
  },
  lineups: {
    home: { type: currentLineupSchema },
    away: { type: currentLineupSchema },
  },
  options: {
    serve: { type: String, enum: ["home", "away"] },
    time: {
      start: { type: String },
      end: { type: String },
    },
  },
  entries: [entrySchema],
  ver: { type: Number, default: 0 },
});

const entriesPath = setSchema.path("entries") as Schema.Types.DocumentArray;
entriesPath.discriminator(EntryType.RALLY, rallySchema);
entriesPath.discriminator(EntryType.SUBSTITUTION, substitutionSchema);
entriesPath.discriminator(EntryType.TIMEOUT, timeoutSchema);
entriesPath.discriminator(EntryType.CHALLENGE, challengeSchema);

export interface GameDocument extends Document {
  result?: MatchResult | null;
  teamId: Types.ObjectId;
  info: MatchDocument;
  teams: {
    home: TeamDocument;
    away: TeamDocument;
  };
  sets: SetDocument[];
}

const gameSchema = new Schema<GameDocument>(
  {
    result: { type: matchResultSchema, default: undefined },
    teamId: {
      type: Schema.Types.ObjectId,
      ref: "Team",
    },
    info: { type: matchSchema },
    teams: {
      home: { type: teamSchema },
      away: { type: teamSchema },
    },
    sets: [{ type: setSchema }],
  },
  {
    timestamps: true,
  },
);

gameSchema.index({ teamId: 1 });

export const Game =
  (models.Game as Model<GameDocument>) ||
  model<GameDocument>("Game", gameSchema, "games");
