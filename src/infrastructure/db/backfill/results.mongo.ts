import {
  EntryType,
  isEndedByHand,
  isSameResult,
  isSetCounted,
  judgeGame,
  type GameResults,
  type MatchResult,
  type ScoredSet,
  type SetResult,
} from "@/entities/game";
import { readResult } from "@/infrastructure/db/repositories/game.mapping.mongo";
import {
  unchangedSince,
  type VersionedGame,
} from "@/infrastructure/db/repositories/game.version.mongo";
import type { mongo } from "mongoose";

type StoredGame = Omit<VersionedGame<mongo.ObjectId>, "result" | "sets"> & {
  result?: MatchResult | null;
  win?: boolean | null;
  sets?: {
    ver?: number;
    result?: SetResult | null;
    win?: boolean | null;
    targetScore?: number | null;
    entries?: {
      type?: string;
      home?: { score: number };
      away?: { score: number };
    }[];
  }[];
};

export type ResultChangeReport = {
  gameId: string;
  before: MatchResult["winner"] | null;
  after: MatchResult["winner"] | null;
  isExpected: boolean;
};

export type BackfillReport = {
  scanned: number;
  outdated: number;
  written: number;
  contended: string[];
  changes: ResultChangeReport[];
};

const MAX_ATTEMPTS = 5;

const toScoredSet = (
  set: NonNullable<StoredGame["sets"]>[number],
): ScoredSet => {
  const rally = set.entries?.findLast(({ type }) => type === EntryType.RALLY);
  return {
    lastScore:
      rally?.home && rally.away
        ? { home: rally.home.score, away: rally.away.score }
        : null,
    targetScore: set.targetScore ?? undefined,
    result: readResult<SetResult>(set),
  };
};

function judgeStored(game: StoredGame) {
  const sets = (game.sets ?? []).map(toScoredSet);
  const results: GameResults = judgeGame({
    setCount: game.info?.scoring?.setCount,
    result: readResult<MatchResult>(game),
    sets,
  });
  const hasSetInProgress = sets.some(
    (set, i) => isSetCounted(set) && !results.sets[i],
  );
  return { results, hasSetInProgress };
}

const isOutdated = <R extends SetResult | MatchResult>(
  stored: R | null | undefined,
  judged: R | null,
) =>
  stored === undefined ||
  (!isEndedByHand(stored) && !isSameResult(stored, judged));

function outdatedResults(game: StoredGame, { sets, result }: GameResults) {
  return Object.fromEntries([
    ...(isOutdated(game.result, result) ? [["result", result]] : []),
    ...(game.sets ?? []).flatMap((set, i) =>
      isOutdated(set.result, sets[i]!) ? [[`sets.${i}.result`, sets[i]]] : [],
    ),
  ]);
}

export async function backfillResults(
  games: mongo.Collection,
  { write }: { write: boolean },
): Promise<BackfillReport> {
  const report: BackfillReport = {
    scanned: 0,
    outdated: 0,
    written: 0,
    contended: [],
    changes: [],
  };

  const ids = await games.find({}, { projection: { _id: 1 } }).toArray();
  for (const { _id } of ids) {
    for (let attempt = 1; ; attempt++) {
      const game = await games.findOne<StoredGame>({ _id });
      if (!game) break;

      const { results, hasSetInProgress } = judgeStored(game);
      const values = outdatedResults(game, results);
      const isUpToDate = Object.keys(values).length === 0;
      const isWritten =
        write &&
        !isUpToDate &&
        (await games.updateOne(unchangedSince(game), { $set: values }))
          .matchedCount === 1;
      const lostRace = write && !isUpToDate && !isWritten;
      if (lostRace && attempt < MAX_ATTEMPTS) continue;

      report.scanned += 1;
      if (!isUpToDate) report.outdated += 1;
      if (isWritten) report.written += 1;
      if (lostRace) report.contended.push(String(_id));

      const before = readResult<MatchResult>(game)?.winner ?? null;
      const after = results.result?.winner ?? null;
      if (before !== after)
        report.changes.push({
          gameId: String(_id),
          before,
          after,
          isExpected: after === null && hasSetInProgress,
        });
      break;
    }
  }

  return report;
}
