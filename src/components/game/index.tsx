"use client";
import { matchStateOf } from "@/lib/features/game/helpers";
import { LoadingCourt } from "@/components/custom/court";
import { ErrorPage } from "@/components/custom/error/error-page";
import { ReadErrorPage } from "@/components/custom/error/read-error-page";
import { GameCourt } from "@/components/game/court";
import { GameHeader } from "@/components/game/header";
import {
  GameSheets,
  type GameSheet,
  type SheetOpeners,
} from "@/components/game/options";
import { EntriesEditDialog } from "@/components/game/options/edit/dialog";
import { NewSetButton } from "@/components/game/new-set-button";
import { GameOptionsSummary } from "@/components/game/options/summary";
import { GamePanel } from "@/components/game/panel";
import { useSubmitEntryDraft } from "@/components/game/panel/moves/oppo";
import { SetOptions } from "@/components/game/set-options";
import { MatchResultDialog } from "@/components/game/settings/result-dialog";
import { StatsForOneSet } from "@/components/game/stats";
import { UnconfirmedSetDialog } from "@/components/game/unconfirmed-set-dialog";
import { UnsentNotice } from "@/components/game/unsent-notice";
import {
  SummaryDrawer,
  type SummaryDrawerState,
} from "@/components/game/summary-drawer";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useCausePreselection } from "@/hooks/use-cause-preselection";
import { useClearReopenedCompletion } from "@/hooks/use-clear-reopened-completion";
import { useGame } from "@/hooks/use-data";
import { useLoadSetLineup } from "@/hooks/use-load-set-lineup";
import { useDropAbandonedGuardEntry } from "@/hooks/use-match-navigation";
import { usePendingWritesContext } from "@/hooks/use-pending-writes";
import { useScoreTip } from "@/hooks/use-score-tip";
import { errorInsteadOf, isMissing } from "@/lib/api/read-error";
import { gameActions } from "@/lib/features/game/game-slice";
import { useAppDispatch, useAppSelector } from "@/lib/redux/hooks";
import { cn } from "@/lib/utils";
import { useEffect, useRef, useState, type ComponentProps } from "react";

const SubmittingSummaryDrawer = (
  props: Omit<ComponentProps<typeof SummaryDrawer>, "onSubmit">,
) => {
  const submitEntryDraft = useSubmitEntryDraft(props.gameId, "general");
  return <SummaryDrawer {...props} onSubmit={submitEntryDraft} />;
};

const Game = ({ gameId, setIndex }: { gameId: string; setIndex: number }) => {
  const { game, isLoading, error, mutate } = useGame(gameId);
  const dispatch = useAppDispatch();
  const isInitialized = useAppSelector(
    (state) => state.game.id === gameId && state.game.setIndex === setIndex,
  );

  useEffect(() => {
    dispatch(gameActions.closeEntryEdit());
  }, [dispatch]);

  useEffect(() => {
    if (game) dispatch(gameActions.initialize({ game, setIndex }));
  }, [setIndex, game, dispatch]);

  const readError = errorInsteadOf(game, error);
  if (readError)
    return (
      <ReadErrorPage
        errors={[readError]}
        onRetry={() => mutate()}
        isParentMissing={isMissing(readError)}
      />
    );
  if (game && !game.sets[setIndex]) return <ErrorPage state="dataNotFound" />;
  if (isLoading || !isInitialized) return <GameSkeleton gameId={gameId} />;

  return <RecordingPage gameId={gameId} setIndex={setIndex} />;
};

const RecordingPage = ({
  gameId,
  setIndex,
}: {
  gameId: string;
  setIndex: number;
}) => {
  const [opened, setOpened] = useState<{
    sheet: GameSheet;
    isRecording: boolean;
  } | null>(null);
  const [drawerState, setDrawerState] = useState<SummaryDrawerState>("idle");
  const isSetInProgress = useAppSelector(
    (state) => state.game.general.status.isSetInProgress,
  );
  const isChoosingSubstitute = useAppSelector(
    (state) => state.game.general.status.panel === "substitutes",
  );
  const isEnteringRally = useAppSelector(({ game: { general } }) => {
    const { player, loser, choice } = general.entryDraft;
    return player !== null || loser !== null || choice !== null;
  });
  const statsOpenerRef = useRef<HTMLButtonElement>(null);
  const settingsOpenerRef = useRef<HTMLButtonElement>(null);
  const openers = { stats: statsOpenerRef, settings: settingsOpenerRef };
  const { isOn: isPreselecting } = useCausePreselection();
  const { retry, discard } = usePendingWritesContext();
  const tip = useScoreTip(isSetInProgress && !isEnteringRally);
  useDropAbandonedGuardEntry(true);

  useClearReopenedCompletion(gameId, setIndex, isSetInProgress);

  const isRecording = opened?.isRecording ?? isSetInProgress;
  const openSheet = (sheet: GameSheet) => setOpened({ sheet, isRecording });

  const toggleDrawer = () =>
    setDrawerState((s) => (s === "idle" ? "expanded" : "idle"));

  return (
    <>
      {isRecording ? (
        <div className="flex h-full w-full max-w-160 flex-col items-center justify-start overflow-hidden">
          <div
            data-testid="recording-controls"
            inert={drawerState === "expanded"}
            className="contents"
          >
            <GameHeader
              gameId={gameId}
              tip={tip}
              openers={openers}
              onStatsOpen={() => openSheet("stats")}
              onSettingsOpen={() => openSheet("settings")}
            />

            <div className="flex min-h-0 w-full flex-1 flex-col gap-1 overflow-y-auto pt-1 pb-21">
              <div
                className={cn(
                  "w-full overflow-hidden rounded-xl",
                  isChoosingSubstitute ? "flex min-h-0 flex-col" : "shrink-0",
                )}
              >
                <GameCourt gameId={gameId} mode="general" />
              </div>
              <div className="flex min-h-48 w-full flex-1 flex-col">
                <GamePanel
                  gameId={gameId}
                  mode="general"
                  className="min-h-0 flex-1"
                  isPreselecting={isPreselecting}
                />
              </div>
            </div>
          </div>
          <SubmittingSummaryDrawer
            gameId={gameId}
            state={drawerState}
            onToggle={toggleDrawer}
            onEntryRetry={() => void retry()}
            onEntryDiscard={discard}
          />
          <EntriesEditDialog gameId={gameId} />
        </div>
      ) : (
        <Interval
          gameId={gameId}
          setIndex={setIndex}
          isReopened={isSetInProgress}
          openers={openers}
          onSettingsOpen={() => openSheet("settings")}
        />
      )}
      <GameSheets
        gameId={gameId}
        setIndex={setIndex}
        sheet={opened?.sheet ?? null}
        openers={openers}
        onClose={() => setOpened(null)}
      />
    </>
  );
};

function GameSkeleton({ gameId }: { gameId: string }) {
  return (
    <div className="flex h-full w-full max-w-160 flex-col items-center justify-start overflow-hidden">
      <GameHeader gameId={gameId} />
      <div className="flex min-h-0 w-full flex-1 flex-col gap-1 pt-1 pb-21">
        <div className="w-full shrink-0 overflow-hidden rounded-xl">
          <LoadingCourt />
        </div>

        <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-2 overflow-hidden rounded-xl bg-card px-gutter py-2">
          <Skeleton className="h-1.5 w-full rounded-full" />
          <Skeleton className="h-4 w-40" />
          <div className="grid w-full flex-1 grid-cols-2 gap-2 pt-1">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-full min-h-14 w-full" />
            ))}
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 mx-auto h-20 w-full max-w-160 rounded-t-xl bg-card">
        <div className="pt-2 pb-1.5">
          <Skeleton className="mx-auto h-1.5 w-10 rounded-full" />
        </div>
        <div className="grid w-full px-gutter">
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    </div>
  );
}

const Interval = ({
  gameId,
  setIndex,
  isReopened,
  openers,
  onSettingsOpen,
}: {
  gameId: string;
  setIndex: number;
  isReopened: boolean;
  openers: SheetOpeners;
  onSettingsOpen: () => void;
}) => {
  const { game } = useGame(gameId);
  const loadSetLineup = useLoadSetLineup(gameId);
  const nextSetIndex = game?.sets.length ?? setIndex + 1;
  const [newSetIndex, setNewSetIndex] = useState(nextSetIndex);
  const [isMatchEnding, setIsMatchEnding] = useState(false);
  const isMatchOpen = !!game && !matchStateOf(game).isOver;

  const [isNewSetOpen, setIsNewSetOpen] = useState(false);

  const handleNewSetOpen = () => {
    loadSetLineup(nextSetIndex);
    setNewSetIndex(nextSetIndex);
    setIsNewSetOpen(true);
  };

  return (
    <>
      {!isReopened && (
        <UnconfirmedSetDialog gameId={gameId} setIndex={setIndex} />
      )}
      <GameHeader
        gameId={gameId}
        openers={openers}
        onSettingsOpen={onSettingsOpen}
      />
      <div className="w-full px-4">
        <UnsentNotice gameId={gameId} setIndex={setIndex} />
      </div>
      <Accordion
        defaultValue={["stats"]}
        className="w-full pb-[calc(env(safe-area-inset-bottom)+9rem)]"
      >
        <AccordionItem value="stats" className="w-full bg-card">
          <AccordionTrigger className="w-full p-4">數據統計</AccordionTrigger>
          <AccordionContent className="flex w-full flex-col items-center justify-center gap-4">
            <StatsForOneSet gameId={gameId} setIndex={setIndex} />
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="summary" className="w-full bg-card">
          <AccordionTrigger className="w-full p-4">逐球紀錄</AccordionTrigger>
          <AccordionContent className="h-full w-full px-4">
            <GameOptionsSummary gameId={gameId} interactive={false} />
          </AccordionContent>
        </AccordionItem>
      </Accordion>
      <div className="fixed bottom-0 flex w-full flex-col gap-2 bg-background px-4 pt-2 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <NewSetButton game={game} className="w-full" onStart={handleNewSetOpen}>
          新的一局
        </NewSetButton>
        <Dialog open={isNewSetOpen} onOpenChange={setIsNewSetOpen}>
          <SetOptions gameId={gameId} setIndex={newSetIndex} isNewSet />
        </Dialog>
        {isMatchOpen && (
          <Button
            variant="outline-destructive"
            size="lg"
            className="w-full"
            onClick={() => setIsMatchEnding(true)}
          >
            結束比賽
          </Button>
        )}
        <MatchResultDialog
          gameId={gameId}
          open={isMatchEnding}
          onOpenChange={setIsMatchEnding}
        />
      </div>
    </>
  );
};

export default Game;
