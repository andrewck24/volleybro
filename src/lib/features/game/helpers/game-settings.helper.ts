import {
  deriveGameResults,
  isManuallyEnded,
  isMatchOver,
  deriveSetsWon,
  isSameResult,
  openMatchWithSet,
  scoreAt,
  upsertEntries,
  type MatchResult,
  type MatchWinner,
  type SetResult,
  withDerivedResults,
} from "@/entities/game";
import type { GameView } from "@/lib/features/game/types";

export const withTargetScore = (
  game: GameView,
  setIndex: number,
  targetScore: number,
): GameView =>
  withDerivedResults(
    openMatchWithSet(
      game,
      {
        ...game,
        sets: game.sets.with(setIndex, {
          ...game.sets[setIndex]!,
          targetScore,
        }),
      },
      setIndex,
    ),
  );

export type Format = {
  maxSets: number | null;
  targetScore: number | null;
  decidingSetTargetScore: number;
};

export const formatOf = (game: GameView): Format => {
  const { maxSets, targetScore, decidingSetTargetScore } = game.info.format;
  return { maxSets, targetScore: targetScore ?? null, decidingSetTargetScore };
};

export const withFormat = (
  game: GameView,
  { targetScore, ...format }: Format,
): GameView =>
  withDerivedResults({
    ...game,
    info: {
      ...game.info,
      format: { ...format, targetScore: targetScore ?? undefined },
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
  return hasNewerEntries ? withDerivedResults({ ...saved, sets }) : saved;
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
  opened: number[];
  ended: number[];
};

export const getSetScores = (game: GameView, setIndex: number) => {
  const entries = game.sets[setIndex]?.entries;
  return scoreAt(entries, entries?.length ?? 0);
};

export const WINNER_LABELS: Record<MatchWinner, string> = {
  home: "獲勝",
  draw: "和局",
  away: "落敗",
};

export const resultLabel = (result: SetResult | MatchResult | null) =>
  result
    ? `${WINNER_LABELS[result.winner]}${isManuallyEnded(result) ? "（手動）" : ""}`
    : "進行中";

export const matchStateOf = (game: GameView) => {
  const { result } = deriveGameResults(game);
  const { maxSets } = game.info.format;
  return { result, isOver: isMatchOver(maxSets, result) };
};

export const isSetRecordable = (game: GameView, setIndex: number): boolean => {
  const { sets, result } = deriveGameResults(game);
  return sets[setIndex] === null && !isManuallyEnded(result);
};

const overResultOf = (game: GameView) => {
  const { result, isOver } = matchStateOf(game);
  return isOver ? result : null;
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

export type ResultScope = { setIndex: number } | "match";

export function describeResultChange(
  before: GameView,
  after: GameView,
  scope: ResultScope,
): ResultChange;
export function describeResultChange(
  before: GameView,
  after: GameView,
): ResultChange | null;
export function describeResultChange(
  before: GameView,
  after: GameView,
  scope?: ResultScope,
): ResultChange | null {
  const from = deriveGameResults(before);
  const to = deriveGameResults(after);
  const changedSets = to.sets.flatMap((result, i) =>
    isSameResult(result, from.sets[i]) ? [] : [i],
  );
  const matchFrom = overResultOf(before);
  const matchTo = overResultOf(after);
  const isMatchChanged = !isSameResult(matchFrom, matchTo);
  if (!scope && changedSets.length === 0 && !isMatchChanged) return null;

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
      matchTo === null ? "整場比賽會恢復進行中。" : "已記錄的球都會保留。",
    );
  else if (isTallyChanged)
    notes.add(
      `局數從 ${setsBefore.home}：${setsBefore.away} 變成 ${setsAfter.home}：${setsAfter.away}。`,
    );
  if (notes.size === 0) notes.add("已記錄的球都會保留。");

  const setIndex = scope && scope !== "match" ? scope.setIndex : changedSets[0];
  const isMatchAction =
    scope === "match" || (!scope && isMatchChanged) || setIndex === undefined;

  let action = isMatchAction
    ? actionOf(matchFrom, matchTo, "比賽", "比賽")
    : actionOf(
        from.sets[setIndex]!,
        to.sets[setIndex]!,
        `第 ${setIndex + 1} 局`,
        "本局",
      );
  if (scope && !isMatchAction && !from.sets[setIndex!] && !matchFrom && matchTo)
    action = `${action}和比賽`;

  const setIndexes = [...after.sets.keys()];

  return {
    action,
    opened: setIndexes.filter(
      (i) => !isSetRecordable(before, i) && isSetRecordable(after, i),
    ),
    ended: setIndexes.filter(
      (i) =>
        (isSetRecordable(before, i) && !isSetRecordable(after, i)) ||
        (from.sets[i] === null && to.sets[i] !== null),
    ),
    cards: [
      ...changedSets.map((i) => ({
        label: `第 ${i + 1} 局`,
        ...getSetScores(after, i),
        winner: to.sets[i]?.winner ?? null,
      })),
      ...(isMatchChanged || scope === "match"
        ? [
            {
              label: "局數",
              ...setsAfter,
              winner: matchTo?.winner ?? null,
            },
          ]
        : []),
    ],
    note: [...notes].join(""),
  };
}
