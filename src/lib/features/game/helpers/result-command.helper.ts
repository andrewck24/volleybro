import {
  DEFAULT_SET_COUNT,
  deriveGameResults,
  deriveSetsWon,
  isEndedByHand,
  isMatchOver,
  isSameResult,
} from "@/entities/game";
import { isFormatExceeded } from "@/entities/result-command";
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

export type NewSetQuestion = {
  title: string;
  description: string;
  action: string;
};

const NAMES = { home: "獲勝", away: "落敗", draw: "和局" } as const;

export const newSetQuestion = (game: GameView): NewSetQuestion | null => {
  const { sets } = deriveGameResults(game);
  const { result, isOver } = matchStateOf(game);
  const { setCount = DEFAULT_SET_COUNT } = game.info.scoring;
  const name = `第 ${game.sets.length + 1} 局`;
  const action = `新增${name}`;
  const isHandResult = isEndedByHand(result);

  if (isFormatExceeded(game))
    return {
      title: `要新增${name}，並改成不限局數嗎？`,
      description: `BO${setCount} 最多 ${setCount} 局。改成不限局數後，會依雙方贏的局數判定勝、敗或和局。${isHandResult ? "手動選擇的結果會取消。" : ""}`,
      action: "新增並更改賽制",
    };
  if (isHandResult)
    return {
      title: `比賽已手動結束（${NAMES[result!.winner]}），還要新增${name}嗎？`,
      description: "手動選擇的結果會取消，之後依局數判定。",
      action,
    };
  if (isOver) {
    const { home, away } = deriveSetsWon(game.sets);
    return {
      title: `比賽已經分出勝負（${home}：${away}），還要新增${name}嗎？`,
      description: `${name}開始記錄後，比賽會顯示進行中。`,
      action,
    };
  }

  const open = game.sets.findLastIndex(
    (set, i) => !sets[i] && set.entries.length > 0,
  );
  return open === -1
    ? null
    : {
        title: `第 ${open + 1} 局還在進行中，要直接新增${name}嗎？`,
        description: "兩局可以同時進行，各自記錄。",
        action,
      };
};
