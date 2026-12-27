import type {
  EntryRef,
  AddSetOptions,
  IGameRepository,
  ScoringChange,
  SettingChange,
} from "@/applications/repositories/game.repository.interface";
import {
  applyMatchResult,
  applyNewSet,
  applySetResult,
  isExpectedMatchResult,
  isExpectedSetResult,
  isNewSetConfirmed,
  newSetConfirmation,
  matchResultExpectation,
  unfinishedSetIndexes,
  setResultExpectation,
  type MatchResultCommand,
  type SetResultCommand,
} from "@/entities/result-command";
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
  type MatchInfoChange,
  type Set,
  assertSetCanBeAdded,
  assertSetCountAllowed,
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
  toGameSummary,
  toLineupWrite,
  type RawGame,
  type RawSummary,
  type RawSet,
} from "@/infrastructure/db/repositories/game.mapping.mongo";
import {
  atVer,
  MAX_ATTEMPTS,
  unchangedSince,
  type VersionedGame,
} from "@/infrastructure/db/repositories/game.version.mongo";
import { translateRepositoryError } from "@/infrastructure/db/repositories/error-translation.mongo";
import { type Lineup } from "@/entities/team";
import { OBJECT_ID_RE } from "@/shared/object-id";
import mongoose, { type AnyBulkWriteOperation } from "mongoose";

type RawEntry = NonNullable<RawSet["entries"]>[number];
const toRawEntry = (entry: Entry) =>
  mapEntryWrite(
    entry as unknown as Record<string, unknown>,
  ) as unknown as RawEntry;

type RawSnapshot = VersionedGame<mongoose.Types.ObjectId>;

const MATCH_INFO_PATHS = {
  homeName: "teams.home.name",
  homeNickname: "teams.home.nickname",
  awayName: "teams.away.name",
  awayNickname: "teams.away.nickname",
  name: "info.name",
  date: "info.time.date",
  number: "info.number",
  phase: "info.phase",
  division: "info.division",
  category: "info.category",
  start: "info.time.start",
  city: "info.location.city",
  hall: "info.location.hall",
} satisfies Record<keyof MatchInfoChange, string>;

const resultWrites = ({ sets, result }: GameResults) => ({
  result,
  ...Object.fromEntries(
    sets.map((setResult, i) => [`sets.${i}.result`, setResult]),
  ),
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

function requireFound<T>(
  value: T | null | undefined,
  resource: "game" | "set",
): T {
  if (value != null) return value;
  throw resource === "game"
    ? new NotFoundError(GameReason.GAME_NOT_FOUND, "Game not found")
    : new NotFoundError(GameReason.SET_NOT_FOUND, "Set not found");
}

const resultChanged = (current: unknown) =>
  new ConflictError(
    GameReason.RESULT_CHANGED,
    "The result is no longer the expected one",
    undefined,
    current,
  );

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

  async updateMatchInfo(
    gameId: string,
    teamId: string,
    change: MatchInfoChange,
  ): Promise<Game> {
    const set: Record<string, string | number> = {};
    const unset: Record<string, ""> = {};
    for (const field of Object.keys(
      MATCH_INFO_PATHS,
    ) as (keyof MatchInfoChange)[]) {
      const value = change[field];
      const path = MATCH_INFO_PATHS[field];
      if (value === null) unset[path] = "";
      else if (value !== undefined) set[path] = value;
    }

    try {
      const doc = await this.model
        .findOneAndUpdate(
          { _id: gameId, teamId },
          { $set: set, $unset: unset },
          { returnDocument: "after" },
        )
        .exec();
      return fromDocument(requireFound(doc, "game"));
    } catch (error) {
      throw translateRepositoryError(error);
    }
  }

  private async findSnapshot(gameId: string) {
    const raw = requireFound(
      await this.model.findById(gameId).lean<RawSnapshot>().exec(),
      "game",
    );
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
    const resource =
      !doc && !(await this.model.exists({ _id: gameId }).exec())
        ? "game"
        : "set";
    const [set] =
      (requireFound(doc, resource).toObject() as unknown as { sets?: RawSet[] })
        .sets ?? [];
    return set ?? {};
  }

  private async retryOnConflict(attempt: () => Promise<boolean>) {
    for (let i = 0; i < MAX_ATTEMPTS; i++) if (await attempt()) return;
    throw new Error("Set writes kept losing to concurrent writes");
  }

  async addSet(
    { gameId, setIndex }: EntryRef,
    set: Set,
    { clearTeamLineup = false, confirmed }: AddSetOptions = {},
  ): Promise<Game> {
    try {
      const [doc] = toGameDoc({ sets: [set] }).sets as unknown[];
      await this.retryOnConflict(async () => {
        const { game, unchanged } = await this.findSnapshot(gameId);
        assertSetCanBeAdded(game, setIndex);

        if (!isNewSetConfirmed(game, confirmed))
          throw resultChanged(newSetConfirmation(game));

        const next = applyNewSet(game);
        const { matchedCount } = await this.model.updateOne(unchanged, {
          $set: {
            [`sets.${setIndex}`]: doc,
            ...(next !== game && {
              "info.scoring.setCount": next.info.scoring.setCount,
              ...resultWrites(deriveGameResults(next)),
            }),
          },
          ...(next !== game &&
            setIndex > 0 && {
              $inc: Object.fromEntries(
                game.sets.map((_, i) => [`sets.${i}.ver`, 1]),
              ),
            }),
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
            "startingLineups" | "entries" | "result" | "targetScore"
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
        requireFound(game.sets[setIndex], "set");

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
            ...(change.setIndexes.length > 0 && {
              $inc: Object.fromEntries(
                change.setIndexes.map((i) => [`sets.${i}.ver`, 1]),
              ),
            }),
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
        const set = requireFound(game.sets[setIndex], "set");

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
        assertSetCountAllowed(requested.setCount, game.sets.length);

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

  async changeSetResult(
    { gameId, setIndex }: EntryRef,
    { expected, requested }: SetResultCommand,
  ): Promise<Game> {
    try {
      return await this.changeSettings(gameId, (game) => {
        requireFound(game.sets[setIndex], "set");

        const next = applySetResult(game, setIndex, requested);
        if (next === game) return null;
        if (!isExpectedSetResult(game, setIndex, expected))
          throw resultChanged(setResultExpectation(game, setIndex));

        return { game: next, values: {}, setIndexes: [...game.sets.keys()] };
      });
    } catch (error) {
      throw translateRepositoryError(error);
    }
  }

  async changeMatchResult(
    gameId: string,
    { expected, requested }: MatchResultCommand,
  ): Promise<Game> {
    try {
      return await this.changeSettings(gameId, (game) => {
        const named = new Set(requested?.sets.map(({ setIndex }) => setIndex));
        if ([...named].some((setIndex) => !game.sets[setIndex]))
          throw new ValidationError(
            CommonReason.INVALID_INPUT,
            "The request names a set that does not exist",
          );

        const next = applyMatchResult(game, requested);
        if (next === game) return null;
        if (!isExpectedMatchResult(game, expected))
          throw resultChanged(matchResultExpectation(game));
        if (requested && unfinishedSetIndexes(game).some((i) => !named.has(i)))
          throw new ConflictError(
            GameReason.UNLISTED_SET,
            "A set with rallies has no result in the request",
          );

        return { game: next, values: {}, setIndexes: [...game.sets.keys()] };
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
      if (lastId && OBJECT_ID_RE.test(lastId)) {
        matchFilter._id = { $lt: new mongoose.Types.ObjectId(lastId) };
      }

      const results = await this.model
        .aggregate<RawSummary>([
          { $match: matchFilter },
          { $sort: { _id: -1 } },
          { $limit: limit + 1 },
          {
            $addFields: {
              sets: {
                $map: {
                  input: "$sets",
                  as: "set",
                  in: {
                    result: "$$set.result",
                    targetScore: "$$set.targetScore",
                    lastRally: {
                      $arrayElemAt: [
                        {
                          $filter: {
                            input: "$$set.entries",
                            as: "entry",
                            cond: { $eq: ["$$entry.type", EntryType.RALLY] },
                          },
                        },
                        -1,
                      ],
                    },
                  },
                },
              },
            },
          },
          {
            $project: {
              result: 1,
              info: 1,
              "sets.result": 1,
              "sets.targetScore": 1,
              "sets.lastRally.home.score": 1,
              "sets.lastRally.away.score": 1,
              "teams.home._id": 1,
              "teams.home.name": 1,
              "teams.home.nickname": 1,
              "teams.away._id": 1,
              "teams.away.name": 1,
              "teams.away.nickname": 1,
            },
          },
        ])
        .exec();

      const hasMore = results.length > limit;
      const data = (hasMore ? results.slice(0, limit) : results).map(
        toGameSummary,
      );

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
