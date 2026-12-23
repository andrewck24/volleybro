import {
  DEFAULT_SET_COUNT,
  deriveGameResults,
  deriveSetsWon,
  hasRallies,
  isEndedByHand,
} from "@/entities/game";
import { isFormatExceeded } from "@/entities/result-command";
import {
  matchStateOf,
  WINNER_LABELS,
} from "@/lib/features/game/helpers/game-settings.helper";
import type { GameView } from "@/lib/features/game/types";

export type NewSetQuestion = {
  title: string;
  description: string;
  action: string;
};

export const newSetQuestion = (game: GameView): NewSetQuestion | null => {
  const { sets } = deriveGameResults(game);
  const { result, isOver } = matchStateOf(game);
  const { setCount = DEFAULT_SET_COUNT } = game.info.scoring;
  const name = `第 ${game.sets.length + 1} 局`;
  const action = `新增${name}`;
  const isHandResult = isEndedByHand(result);

  const open = game.sets.findLastIndex((set, i) => !sets[i] && hasRallies(set));
  const stillOpen = open === -1 ? "" : `第 ${open + 1} 局還在進行中。`;

  if (isFormatExceeded(game))
    return {
      title: `要新增${name}，並改成不限局數嗎？`,
      description: `${stillOpen}BO${setCount} 最多 ${setCount} 局。改成不限局數後，會依雙方贏的局數判定勝、敗或和局。${isHandResult ? "手動選擇的結果會取消。" : ""}`,
      action: "新增並更改賽制",
    };
  if (isHandResult)
    return {
      title: `比賽已手動結束（${WINNER_LABELS[result!.winner]}），還要新增${name}嗎？`,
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

  return open === -1
    ? null
    : {
        title: `第 ${open + 1} 局還在進行中，要直接新增${name}嗎？`,
        description: "兩局可以同時進行，各自記錄。",
        action,
      };
};
