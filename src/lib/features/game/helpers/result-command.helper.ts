import {
  DEFAULT_SET_COUNT,
  deriveGameResults,
  deriveSetsWon,
  isMatchOver,
  isSameResult,
} from "@/entities/game";
import {
  getSetScores,
  type ResultCard,
  type ResultChange,
} from "@/lib/features/game/helpers/game-settings.helper";
import type { GameView } from "@/lib/features/game/types";

export type ResultScope = { setIndex: number } | "match";

export const matchStateOf = (game: GameView) => {
  const { result } = deriveGameResults(game);
  const { setCount = DEFAULT_SET_COUNT } = game.info.scoring;
  return { result, isOver: isMatchOver(setCount, result) };
};

export const describeResultCommand = (
  before: GameView,
  after: GameView,
  scope: ResultScope,
): ResultChange => {
  const from = deriveGameResults(before);
  const to = deriveGameResults(after);
  const changedSets = to.sets.flatMap((result, i) =>
    isSameResult(result, from.sets[i]) ? [] : [i],
  );
  const match = { from: matchStateOf(before), to: matchStateOf(after) };
  const isMatchChanged =
    match.from.isOver !== match.to.isOver ||
    (match.to.isOver && !isSameResult(from.result, to.result));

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
      match.to.isOver ? "已記錄的球都會保留。" : "整場比賽會恢復進行中。",
    );
  else if (isTallyChanged)
    notes.add(
      `局數從 ${setsBefore.home}：${setsBefore.away} 變成 ${setsAfter.home}：${setsAfter.away}。`,
    );
  if (notes.size === 0) notes.add("已記錄的球都會保留。");

  const matchCard: ResultCard = {
    label: "局數",
    ...setsAfter,
    winner: match.to.isOver ? (to.result?.winner ?? null) : null,
  };

  return {
    action: actionOf(scope, from, to, match, isMatchChanged),
    cards: [
      ...changedSets.map((i) => ({
        label: `第 ${i + 1} 局`,
        ...getSetScores(after, i),
        winner: to.sets[i]?.winner ?? null,
      })),
      ...(isMatchChanged || scope === "match" ? [matchCard] : []),
    ],
    note: [...notes].join(""),
  };
};

const actionOf = (
  scope: ResultScope,
  from: ReturnType<typeof deriveGameResults>,
  to: ReturnType<typeof deriveGameResults>,
  match: { from: { isOver: boolean }; to: { isOver: boolean } },
  isMatchChanged: boolean,
) => {
  if (scope === "match") {
    if (!match.from.isOver) return "結束比賽";
    return match.to.isOver ? "更改比賽結果" : "恢復比賽";
  }

  const set = `第 ${scope.setIndex + 1} 局`;
  if (!from.sets[scope.setIndex])
    return isMatchChanged && match.to.isOver
      ? `結束${set}和比賽`
      : `結束${set}`;
  return to.sets[scope.setIndex] ? "更改本局結果" : `恢復${set}`;
};
