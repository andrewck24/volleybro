import type {
  EntryRef,
  IGameRepository,
  ScoringChange,
  SettingChange,
} from "@/applications/repositories/game.repository.interface";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
  CommonReason,
  GameReason,
} from "@/entities/errors";
import {
  EntryType,
  type Entry,
  type EntryWrite,
  type Game,
  type GameResults,
  type GameSummary,
  type MatchScoring,
  type Set,
  deriveGameResults,
  deriveUnsavedResults,
  planEntryUpserts,
  upsertEntries,
} from "@/entities/game";
import {
  GameDocument,
  Game as GameModel,
} from "@/infrastructure/db/mongoose/schemas/game";
import {
  mapEntryWrite,
  toGame,
  toGameDoc,
  mapSetRead,
  toLineupWrite,
  type RawGame,
  type RawSet,
} from "@/infrastructure/db/repositories/game.mapping.mongo";
import { translateRepositoryError } from "@/infrastructure/db/repositories/error-translation.mongo";
import { type Lineup } from "@/entities/team";
import mongoose, { type AnyBulkWriteOperation } from "mongoose";

type RawEntry = NonNullable<RawSet["entries"]>[number];
const toRawEntry = (entry: Entry) =>
  mapEntryWrite(
    entry as unknown as Record<string, unknown>,
  ) as unknown as RawEntry;

const MAX_ATTEMPTS = 5;

const atVer = (path: string, ver: number) => ({
  [`${path}.ver`]: ver ? ver : { $not: { $gt: 0 } },
});

type RawSnapshot = {
  _id: mongoose.Types.ObjectId;
  info?: { scoring?: Partial<MatchScoring> };
  sets?: RawSet[];
};

const unchangedSince = ({ _id, info, sets = [] }: RawSnapshot) => ({
  _id,
  sets: { $size: sets.length },
  "info.scoring.setCount": info?.scoring?.setCount ?? null,
  "info.scoring.targetScore": info?.scoring?.targetScore ?? null,
  "info.scoring.decidingSetPoints": info?.scoring?.decidingSetPoints ?? null,
  ...Object.assign(
    {},
    ...sets.map(({ ver }, i) => atVer(`sets.${i}`, ver ?? 0)),
  ),
});

const resultWrites = ({ sets, win }: GameResults) => ({
  win,
  ...Object.fromEntries(sets.map((setWin, i) => [`sets.${i}.win`, setWin])),
});

const isSameScoring = (
  a: ScoringChange["expected"],
  b: ScoringChange["expected"],
) =>
  a.setCount === b.setCount &&
  a.targetScore === b.targetScore &&
  a.decidingSetPoints === b.decidingSetPoints;

const lineupWrites = (path: string, lineups: Set["lineups"]) =>
  Object.fromEntries(
    Object.entries(lineups)
      .filter(([, lineup]) => lineup)
      .map(([side, lineup]) => [
        `${path}.lineups.${side}`,
        toLineupWrite(lineup as unknown as Parameters<typeof toLineupWrite>[0]),
      ]),
  );

const fromDocument = (doc: GameDocument): Game =>
  toGame(doc.toObject() as RawGame);

export class GameRepositoryImpl implements IGameRepository {
  private readonly model = GameModel;

  async findById(id: string): Promise<Game | null> {
    try {
      const doc = await this.model.findById(id).exec();
      return doc ? fromDocument(doc) : null;
    } catch (error) {
      throw translateRepositoryError(error);
    }
  }

  async create(data: Omit<Game, "id">): Promise<Game> {
    try {
      const doc = await this.model.create(toGameDoc(data) as object);
      return fromDocument(doc);
    } catch (error) {
      throw translateRepositoryError(error);
    }
  }

  private async findSnapshot(gameId: string) {
    const raw = await this.model.findById(gameId).lean<RawSnapshot>().exec();
    if (!raw)
      throw new NotFoundError(GameReason.GAME_NOT_FOUND, "Game not found");
    return {
      game: fromDocument(this.model.hydrate(raw)),
      unchanged: unchangedSince(raw),
    };
  }

  private async findSet({ gameId, setIndex }: EntryRef): Promise<RawSet> {
    const doc = await this.model
      .findOne(
        { _id: gameId, [`sets.${setIndex}`]: { $exists: true } },
        { sets: { $slice: [setIndex, 1] } },
      )
      .exec();
    if (!doc) {
      const game = await this.model.exists({ _id: gameId }).exec();
      throw game
        ? new NotFoundError(GameReason.SET_NOT_FOUND, "Set not found")
        : new NotFoundError(GameReason.GAME_NOT_FOUND, "Game not found");
    }
    const [set] = (doc.toObject() as unknown as { sets?: RawSet[] }).sets ?? [];
    return set ?? {};
  }

  private async retryOnConflict(attempt: () => Promise<boolean>) {
    for (let i = 0; i < MAX_ATTEMPTS; i++) if (await attempt()) return;
    throw new Error("Set writes kept losing to concurrent writes");
  }

  async addSet(
    { gameId, setIndex }: EntryRef,
    set: Set,
    { clearTeamLineup = false } = {},
  ): Promise<Game> {
    try {
      const [doc] = toGameDoc({ sets: [set] }).sets as unknown[];
      await this.retryOnConflict(async () => {
        const { game, unchanged } = await this.findSnapshot(gameId);
        if (game.sets.length !== setIndex)
          throw new ValidationError(
            CommonReason.INVALID_INPUT,
            "A set can only be added after the game's last set",
          );
        if (deriveGameResults(game).win !== null)
          throw new ValidationError(
            GameReason.MATCH_DECIDED,
            "A set cannot be added to a decided match",
          );
        if (setIndex >= game.info.scoring.setCount)
          throw new ValidationError(
            GameReason.SET_COUNT_REACHED,
            "The match format has no further set",
          );

        const { matchedCount } = await this.model.updateOne(unchanged, {
          $push: { sets: doc },
          ...(clearTeamLineup && { $unset: { "teams.home.lineup": "" } }),
        });
        return matchedCount === 1;
      });
      return (await this.findById(gameId))!;
    } catch (error) {
      throw translateRepositoryError(error);
    }
  }

  async updateSet(
    ref: EntryRef,
    { options, lineup }: { options: Set["options"]; lineup?: Lineup },
  ): Promise<Game> {
    const path = `sets.${ref.setIndex}`;
    try {
      await this.retryOnConflict(async () => {
        const current = await this.findSet(ref);
        const set: Record<string, unknown> = {
          [`${path}.options`]: options,
        };
        if (lineup) {
          const { startingLineups, entries } = mapSetRead(
            current,
          ) as unknown as Pick<Set, "startingLineups" | "entries">;
          const starting = { ...startingLineups, home: lineup };
          const result = upsertEntries(
            { startingLineups: starting, entries },
            [],
          );
          if ("invalid" in result)
            throw new ValidationError(
              GameReason.INVALID_SUBSTITUTION,
              "The starting lineup invalidates a recorded substitution",
            );
          Object.assign(set, lineupWrites(path, result.set.lineups), {
            [`${path}.startingLineups.home`]: toLineupWrite(lineup),
          });
        }
        const result = await this.model.updateOne(
          {
            _id: ref.gameId,
            [`${path}`]: { $exists: true },
            ...atVer(path, current.ver ?? 0),
          },
          { $set: set, $inc: { [`${path}.ver`]: 1 } },
        );
        return result.matchedCount === 1;
      });
      return (await this.findById(ref.gameId))!;
    } catch (error) {
      throw translateRepositoryError(error);
    }
  }

  async upsertEntries(
    ref: EntryRef,
    writes: EntryWrite[],
    operator: string,
  ): Promise<Game> {
    const { setIndex } = ref;
    const path = `sets.${setIndex}`;
    const guard = { _id: ref.gameId, [path]: { $exists: true } };

    try {
      await this.retryOnConflict(async () => {
        const current = await this.findSet(ref);
        const ver = current.ver ?? 0;
        const planned = planEntryUpserts(
          mapSetRead(current) as unknown as Pick<
            Set,
            "startingLineups" | "entries"
          >,
          writes,
          operator,
        );
        if ("invalid" in planned)
          throw new ValidationError(
            GameReason.INVALID_SUBSTITUTION,
            "The substitution does not fit the lineup",
          );
        const { steps } = planned;
        const plan = steps.map((step) =>
          "created" in step
            ? { id: step.id, created: toRawEntry(step.created) }
            : { id: step.id, edited: toRawEntry(step.edited) },
        );
        const lineupSet = lineupWrites(path, planned.set.lineups);

        const last = plan.length - 1;
        const ops = plan.map((step, i): AnyBulkWriteOperation<GameDocument> => {
          const filter = { ...guard, ...atVer(path, ver + i) };
          const bump = { [`${path}.ver`]: 1 };
          return "created" in step
            ? {
                updateOne: {
                  filter: {
                    ...filter,
                    [`${path}.entries.id`]: { $ne: step.id },
                  },
                  update: {
                    $push: {
                      [`${path}.entries`]: {
                        $each: [step.created],
                        $sort: { seq: 1 },
                      },
                    },
                    $inc: bump,
                    ...(i === last && { $set: lineupSet }),
                  },
                },
              }
            : {
                updateOne: {
                  filter: { ...filter, [`${path}.entries.id`]: step.id },
                  update: {
                    $set: {
                      [`${path}.entries.$[e]`]: step.edited,
                      ...(i === last && lineupSet),
                    },
                    $inc: bump,
                  },
                  arrayFilters: [{ "e.id": step.id }],
                },
              };
        });

        if (!ops.length) return true;
        const session = await this.model.db.startSession();
        const conflict = new Error("Entry batch lost a race");
        try {
          await session.withTransaction(async () => {
            const result = await this.model.bulkWrite(ops, {
              ordered: true,
              session,
            });
            if (result.matchedCount !== ops.length) throw conflict;
          });
          return true;
        } catch (error) {
          if (error === conflict) return false;
          throw error;
        } finally {
          await session.endSession();
        }
      });
      return (await this.findById(ref.gameId))!;
    } catch (error) {
      throw translateRepositoryError(error);
    }
  }

  async completeSet({ gameId, setIndex }: EntryRef): Promise<void> {
    try {
      await this.retryOnConflict(async () => {
        const { game, unchanged } = await this.findSnapshot(gameId);
        if (!game.sets[setIndex])
          throw new NotFoundError(GameReason.SET_NOT_FOUND, "Set not found");

        const unsaved = deriveUnsavedResults(game, setIndex);
        if (!unsaved) return true;

        const written = await this.model
          .findOneAndUpdate(
            unchanged,
            { $set: resultWrites(unsaved.results) },
            { projection: { _id: 1 } },
          )
          .exec();
        return written !== null;
      });
    } catch (error) {
      throw translateRepositoryError(error);
    }
  }

  private async changeSettings(
    gameId: string,
    plan: (
      game: Game,
    ) => { game: Game; values: object; setIndexes: number[] } | null,
  ): Promise<Game> {
    await this.retryOnConflict(async () => {
      const { game, unchanged } = await this.findSnapshot(gameId);
      const change = plan(game);
      if (!change) return true;

      const written = await this.model
        .findOneAndUpdate(
          unchanged,
          {
            $set: {
              ...change.values,
              ...resultWrites(deriveGameResults(change.game)),
            },
            $inc: Object.fromEntries(
              change.setIndexes.map((i) => [`sets.${i}.ver`, 1]),
            ),
          },
          { projection: { _id: 1 } },
        )
        .exec();
      return written !== null;
    });
    return (await this.findById(gameId))!;
  }

  async changeTargetScore(
    { gameId, setIndex }: EntryRef,
    { expected, requested }: SettingChange<number>,
  ): Promise<Game> {
    try {
      return await this.changeSettings(gameId, (game) => {
        const set = game.sets[setIndex];
        if (!set)
          throw new NotFoundError(GameReason.SET_NOT_FOUND, "Set not found");

        const current = set.targetScore ?? null;
        if (current === requested) return null;
        if (current !== expected)
          throw new ConflictError(
            GameReason.TARGET_SCORE_CHANGED,
            "The target score is no longer the expected one",
            undefined,
            current,
          );

        return {
          game: {
            ...game,
            sets: game.sets.with(setIndex, { ...set, targetScore: requested }),
          },
          values: { [`sets.${setIndex}.targetScore`]: requested },
          setIndexes: [setIndex],
        };
      });
    } catch (error) {
      throw translateRepositoryError(error);
    }
  }

  async changeScoring(
    gameId: string,
    { expected, requested }: ScoringChange,
  ): Promise<Game> {
    try {
      return await this.changeSettings(gameId, (game) => {
        const { setCount, targetScore, decidingSetPoints } = game.info.scoring;
        const current = {
          setCount,
          targetScore: targetScore ?? null,
          decidingSetPoints,
        };
        if (isSameScoring(current, requested)) return null;
        if (!isSameScoring(current, expected))
          throw new ConflictError(
            GameReason.SCORING_CHANGED,
            "The scoring settings are no longer the expected ones",
            undefined,
            current,
          );
        if (requested.setCount < game.sets.length)
          throw new ValidationError(
            GameReason.SET_COUNT_BELOW_STARTED,
            "More sets have started than the format allows",
          );

        return {
          game: { ...game, info: { ...game.info, scoring: requested } },
          values: {
            "info.scoring.setCount": requested.setCount,
            "info.scoring.targetScore": requested.targetScore,
            "info.scoring.decidingSetPoints": requested.decidingSetPoints,
          },
          setIndexes: [...game.sets.keys()],
        };
      });
    } catch (error) {
      throw translateRepositoryError(error);
    }
  }

  async findGameSummaries(
    teamId: string,
    options: { lastId?: string; limit?: number } = {},
  ): Promise<{ data: GameSummary[]; hasMore: boolean; lastId: string }> {
    try {
      const { lastId, limit = 10 } = options;
      const teamObjectId = new mongoose.Types.ObjectId(teamId);

      const matchFilter: Record<string, unknown> = { teamId: teamObjectId };
      if (lastId && /^[0-9a-fA-F]{24}$/.test(lastId)) {
        matchFilter._id = { $lt: new mongoose.Types.ObjectId(lastId) };
      }

      const results = await this.model
        .aggregate<GameSummary>([
          { $match: matchFilter },
          { $sort: { _id: -1 } },
          { $limit: limit + 1 },
          {
            $addFields: {
              setLastRallies: {
                $map: {
                  input: "$sets",
                  as: "set",
                  in: {
                    $let: {
                      vars: {
                        rallies: {
                          $filter: {
                            input: "$$set.entries",
                            as: "entry",
                            cond: { $eq: ["$$entry.type", EntryType.RALLY] },
                          },
                        },
                      },
                      in: { $arrayElemAt: ["$$rallies", -1] },
                    },
                  },
                },
              },
              setResults: {
                $map: {
                  input: "$sets",
                  as: "set",
                  in: "$$set.win",
                },
              },
            },
          },
          {
            $addFields: {
              "teams.home.scores": {
                $map: {
                  input: "$setLastRallies",
                  as: "lastRally",
                  in: "$$lastRally.home.score",
                },
              },
              "teams.away.scores": {
                $map: {
                  input: "$setLastRallies",
                  as: "lastRally",
                  in: "$$lastRally.away.score",
                },
              },
              "teams.home.sets": {
                $size: {
                  $filter: {
                    input: "$setResults",
                    as: "win",
                    cond: { $eq: ["$$win", true] },
                  },
                },
              },
              "teams.away.sets": {
                $size: {
                  $filter: {
                    input: "$setResults",
                    as: "win",
                    cond: { $eq: ["$$win", false] },
                  },
                },
              },
            },
          },
          {
            $project: {
              id: { $toString: "$_id" },
              win: 1,
              info: 1,
              "teams.home.id": { $toString: "$teams.home._id" },
              "teams.home.name": 1,
              "teams.home.sets": 1,
              "teams.home.scores": 1,
              "teams.away.id": { $toString: "$teams.away._id" },
              "teams.away.name": 1,
              "teams.away.sets": 1,
              "teams.away.scores": 1,
            },
          },
        ])
        .exec();

      const hasMore = results.length > limit;
      const data = hasMore ? results.slice(0, limit) : results;

      return {
        data,
        hasMore,
        lastId: data.length > 0 ? data[data.length - 1]!.id : (lastId ?? ""),
      };
    } catch (error) {
      throw translateRepositoryError(error);
    }
  }
}
