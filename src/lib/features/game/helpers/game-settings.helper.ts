import {
  deriveGameResults,
  deriveSetsWon,
  isSameResult,
  upsertEntries,
  type MatchResult,
  type MatchWinner,
  type SetResult,
} from "@/entities/game";
import { getPreviousScores } from "@/lib/features/game/helpers/queries/previous-scores.helper";
import type { GameView } from "@/lib/features/game/types";

const withResults = (game: GameView): GameView => {
  const results = deriveGameResults(game);
  return {
    ...game,
    result: results.result,
    sets: game.sets.map((set, i) => ({ ...set, result: results.sets[i]! })),
  };
};

export const withTargetScore = (
  game: GameView,
  setIndex: number,
  targetScore: number,
): GameView =>
  withResults({
    ...game,
    sets: game.sets.with(setIndex, { ...game.sets[setIndex]!, targetScore }),
  });

export type Scoring = {
  setCount: number | null;
  targetScore: number | null;
  decidingSetPoints: number;
};

export const scoringOf = (game: GameView): Scoring => {
  const { setCount, targetScore, decidingSetPoints } = game.info.scoring;
  return { setCount, targetScore: targetScore ?? null, decidingSetPoints };
};

export const withScoring = (
  game: GameView,
  { targetScore, ...scoring }: Scoring,
): GameView =>
  withResults({
    ...game,
    info: {
      ...game.info,
      scoring: { ...scoring, targetScore: targetScore ?? undefined },
    },
  });

export const withKnownEntries = (
  saved: GameView,
  known: GameView | undefined,
): GameView => {
  const sets = saved.sets.map((set, i) => {
    const savedEdits = new Map(
      set.entries.map(({ id, editedAt = "" }) => [id, editedAt]),
    );
    const newer = (known?.sets[i]?.entries ?? []).filter(
      ({ id, editedAt = "" }) => {
        const savedEdit = savedEdits.get(id);
        return savedEdit === undefined || editedAt > savedEdit;
      },
    );
    return newer.length > 0 ? upsertEntries(set, newer).set : set;
  });
  const hasNewerEntries = sets.some((set, i) => set !== saved.sets[i]);
  return hasNewerEntries ? withResults({ ...saved, sets }) : saved;
};

export type ResultCard = {
  label: string;
  home: number;
  away: number;
  winner: MatchWinner | null;
};

export type ResultChange = {
  action: string;
  cards: ResultCard[];
  note: string;
};

export const getSetScores = (game: GameView, setIndex: number) => {
  const entries = game.sets[setIndex]?.entries;
  return getPreviousScores(entries, entries?.length ?? 0);
};

const actionOf = (
  before: SetResult | MatchResult | null,
  after: SetResult | MatchResult | null,
  subject: string,
  changed: string,
) =>
  after === null
    ? `恢復${subject}`
    : before === null
      ? `結束${subject}`
      : `更改${changed}結果`;

export const describeResultChange = (
  before: GameView,
  after: GameView,
): ResultChange | null => {
  const from = deriveGameResults(before);
  const to = deriveGameResults(after);
  const changedSets = to.sets.flatMap((result, i) =>
    isSameResult(result, from.sets[i]) ? [] : [i],
  );
  const isMatchChanged = !isSameResult(from.result, to.result);
  const [firstChanged] = changedSets;
  if (firstChanged === undefined && !isMatchChanged) return null;

  const setsBefore = deriveSetsWon(before.sets);
  const setsAfter = deriveSetsWon(after.sets);
  const isTallyChanged =
    setsBefore.home !== setsAfter.home || setsBefore.away !== setsAfter.away;

  const notes = new Set<string>(
    changedSets.map((i) =>
      to.sets[i] === null
        ? "這一局的勝負會取消，可以繼續記錄。"
        : "已記錄的球都會保留。",
    ),
  );
  if (isMatchChanged)
    notes.add(
      to.result === null ? "整場比賽會恢復進行中。" : "已記錄的球都會保留。",
    );
  else if (isTallyChanged)
    notes.add(
      `局數從 ${setsBefore.home}：${setsBefore.away} 變成 ${setsAfter.home}：${setsAfter.away}。`,
    );

  return {
    action: isMatchChanged
      ? actionOf(from.result, to.result, "比賽", "比賽")
      : actionOf(
          from.sets[firstChanged!]!,
          to.sets[firstChanged!]!,
          `第 ${firstChanged! + 1} 局`,
          "本局",
        ),
    cards: [
      ...changedSets.map((i) => ({
        label: `第 ${i + 1} 局`,
        ...getSetScores(after, i),
        winner: to.sets[i]?.winner ?? null,
      })),
      ...(isMatchChanged
        ? [
            {
              label: "局數",
              ...setsAfter,
              winner: to.result?.winner ?? null,
            },
          ]
        : []),
    ],
    note: [...notes].join(""),
  };
};
