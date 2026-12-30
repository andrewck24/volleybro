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
  EmptyMedia,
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
  isManuallyEnded,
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
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  RiAddLine,
  RiArrowRightSLine,
  RiErrorWarningLine,
  RiFileListLine,
  RiTimerFlashLine,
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
        <ul className="-mx-4 divide-y divide-border border-y">
          {game.sets.map((set, index) => {
            const result = results[index];
            const finished = !!result || isManuallyEnded(match.result);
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
            const hasUnsent = writesHaveStopped(writes);
            const end = isEarly ? " · 提前結束" : "";
            const unsent = hasUnsent
              ? ` 有 ${writes.length} 筆紀錄送不出去`
              : "";
            return (
              <li key={index}>
                <Item
                  render={
                    <button
                      type="button"
                      aria-haspopup={finished ? "dialog" : undefined}
                      aria-label={`第 ${index + 1} 局 ${status}${end} ${home}：${away}${unsent}`}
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
                  className="grid min-h-16 grid-cols-[clamp(2.75rem,18vw,4.75rem)_minmax(0,1fr)_clamp(2.5rem,13vw,3.25rem)_1.5rem] gap-1 rounded-none px-3 text-center focus-visible:inset-ring-2 in-card-surface:inset-ring-0"
                >
                  <span
                    aria-hidden
                    className={cn(
                      "text-center text-3xl/none font-semibold tabular-nums",
                      result?.winner === "home"
                        ? "text-primary-text"
                        : "text-muted-foreground",
                    )}
                  >
                    {home}
                  </span>
                  <ItemContent className="items-center gap-0">
                    <ItemTitle className="text-base">
                      第 {index + 1} 局
                    </ItemTitle>
                    <ItemDescription
                      className={cn(
                        "line-clamp-none flex flex-wrap items-center justify-center gap-x-1",
                        !finished && "font-semibold text-primary-text",
                      )}
                    >
                      {status}
                      {isEarly && (
                        <>
                          <span aria-hidden>·</span>
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <RiTimerFlashLine aria-hidden />
                            提前結束
                          </span>
                        </>
                      )}
                    </ItemDescription>
                  </ItemContent>
                  <span
                    aria-hidden
                    className={cn(
                      "text-center text-3xl/none font-semibold tabular-nums",
                      result?.winner === "away"
                        ? "text-away-text"
                        : "text-muted-foreground",
                    )}
                  >
                    {away}
                  </span>
                  <ItemActions>
                    {hasUnsent ? (
                      <RiErrorWarningLine
                        aria-hidden
                        className="size-5 text-error-text"
                      />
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
        <Empty className="my-2 border border-dashed p-6 md:p-6">
          <EmptyHeader className="gap-1">
            <EmptyMedia variant="icon">
              <RiFileListLine />
            </EmptyMedia>
            <EmptyTitle>還沒有任何紀錄</EmptyTitle>
            <EmptyDescription>新增一局以開始記錄</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      <NewSetButton
        game={game}
        variant={game.sets.length ? "outline" : "default"}
        icon={<RiAddLine />}
        onStart={() => {
          setNewSetIndex(game.sets.length);
          loadSetLineup(game.sets.length);
          newSet.open();
        }}
      >
        新增一局
      </NewSetButton>
      {game.info.format.maxSets === null &&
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
        onReopened={() =>
          router.push(`/game/${gameId}/sets/${selectedSet}/entry`)
        }
      />
    </div>
  );
};
