"use client";
import { NewSetButton } from "@/components/game/new-set-button";
import { SetOptions } from "@/components/game/set-options";
import { MatchResultDialog } from "@/components/game/settings/result-dialog";
import { SetSummaryDrawer } from "@/components/game/sets/summary-drawer";
import { writesHaveStopped } from "@/components/game/unsent-notice";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item";
import {
  deriveGameResults,
  isEndedByHand,
  isSetEndedEarly,
  toScoredSet,
} from "@/entities/game";
import { useLoadSetLineup } from "@/hooks/use-load-set-lineup";
import { usePageWindow } from "@/hooks/use-page-window";
import { gameActions } from "@/lib/features/game/game-slice";
import {
  getSetScores,
  matchStateOf,
  WINNER_LABELS,
} from "@/lib/features/game/helpers";
import type { GameView } from "@/lib/features/game/types";
import { useAppDispatch, useAppSelector } from "@/lib/redux/hooks";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  RiAddLine,
  RiArrowRightSLine,
  RiErrorWarningLine,
} from "react-icons/ri";

export const SetsList = ({ game }: { game: GameView }) => {
  const gameId = game.id;
  const router = useRouter();
  const dispatch = useAppDispatch();
  const loadSetLineup = useLoadSetLineup(gameId);
  const pending = useAppSelector((state) => state.pendingWrites.pending);
  const [selectedSet, setSelectedSet] = useState(0);
  const [newSetIndex, setNewSetIndex] = useState(0);
  const rowOpener = useRef<HTMLButtonElement>(null);
  const summary = usePageWindow();
  const newSet = usePageWindow();
  const matchResult = usePageWindow();
  const match = matchStateOf(game);
  const { sets: results } = deriveGameResults(game);

  return (
    <div className="flex w-full flex-col gap-2">
      {game.sets.length ? (
        <ul className="flex flex-col gap-2">
          {game.sets.map((set, index) => {
            const result = results[index];
            const finished = !!result || isEndedByHand(match.result);
            const status = result
              ? WINNER_LABELS[result.winner]
              : finished
                ? "已結束"
                : "進行中";
            const isEarly = isSetEndedEarly(toScoredSet(set));
            const { home, away } = getSetScores(game, index);
            const writes = pending.filter(
              (item) => item.gameId === gameId && item.setIndex === index,
            );
            return (
              <li key={index}>
                <Item
                  render={
                    <button
                      type="button"
                      aria-haspopup={finished ? "dialog" : undefined}
                      onClick={(event) => {
                        if (!finished) {
                          router.push(`/game/${gameId}/sets/${index}/entry`);
                          return;
                        }
                        dispatch(gameActions.closeEntryEdit());
                        dispatch(
                          gameActions.initialize({ game, setIndex: index }),
                        );
                        setSelectedSet(index);
                        rowOpener.current = event.currentTarget;
                        summary.open();
                      }}
                    />
                  }
                  className="flex-nowrap gap-3 px-3"
                >
                  <ItemContent className="gap-0">
                    <ItemTitle>第 {index + 1} 局</ItemTitle>
                    <ItemDescription>
                      {status}
                      {isEarly && " · 提前結束"}
                    </ItemDescription>
                  </ItemContent>
                  <span className="shrink-0 text-base font-semibold whitespace-nowrap tabular-nums">
                    {home}：{away}
                  </span>
                  <ItemActions>
                    {writesHaveStopped(writes) ? (
                      <>
                        <RiErrorWarningLine
                          aria-hidden
                          className="size-5 text-error-text"
                        />
                        <span className="sr-only">
                          有 {writes.length} 筆紀錄送不出去
                        </span>
                      </>
                    ) : (
                      <RiArrowRightSLine
                        aria-hidden
                        className="size-5 text-muted-foreground"
                      />
                    )}
                  </ItemActions>
                </Item>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty className="p-4">
          <EmptyHeader>
            <EmptyTitle>還沒有任何紀錄</EmptyTitle>
            <EmptyDescription>新增一局以開始記錄</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      <NewSetButton
        game={game}
        icon={<RiAddLine />}
        onStart={() => {
          setNewSetIndex(game.sets.length);
          loadSetLineup(game.sets.length);
          newSet.open();
        }}
      >
        新增一局
      </NewSetButton>
      {game.info.scoring.setCount === null &&
        game.sets.length > 0 &&
        !match.isOver && (
          <Button
            variant="ghost-destructive"
            size="lg"
            onClick={matchResult.open}
          >
            結束比賽
          </Button>
        )}
      <MatchResultDialog
        gameId={gameId}
        open={matchResult.isOpen}
        onOpenChange={matchResult.close}
      />
      <Dialog open={newSet.isOpen} onOpenChange={newSet.close}>
        <SetOptions gameId={gameId} setIndex={newSetIndex} isNewSet />
      </Dialog>
      <SetSummaryDrawer
        gameId={gameId}
        setIndex={selectedSet}
        open={summary.isOpen}
        onOpenChange={summary.close}
        finalFocus={rowOpener}
      />
    </div>
  );
};
