"use client";
import { Figure } from "@/components/custom/stats/figures";
import { NewSetButton } from "@/components/game/new-set-button";
import { EntriesEditDialog } from "@/components/game/options/edit/dialog";
import { SetOptions } from "@/components/game/set-options";
import { MatchResultDialog } from "@/components/game/settings/result-dialog";
import { SetSummaryDrawer } from "@/components/game/sets/summary-drawer";
import { UnsentNotice } from "@/components/game/unsent-notice";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  getPreviousRally,
  isEndedByHand,
  isSetEndedEarly,
  isSetFinished,
  toScoredSet,
} from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import { useLoadSetLineup } from "@/hooks/use-load-set-lineup";
import { gameActions } from "@/lib/features/game/game-slice";
import { matchStateOf } from "@/lib/features/game/helpers";
import type { SetView } from "@/lib/features/game/types";
import { useAppDispatch } from "@/lib/redux/hooks";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  RiAddLine,
  RiArrowRightLine,
  RiListCheck,
  RiMoreLine,
  RiTimerFlashLine,
} from "react-icons/ri";

export const SetsList = ({ gameId }: { gameId: string }) => {
  const dispatch = useAppDispatch();
  const { game } = useGame(gameId);
  const loadSetLineup = useLoadSetLineup(gameId);
  const [setIndex, setSetIndex] = useState<number>(0);
  const [isNewSet, setIsNewSet] = useState<boolean>(false);
  const [optionsOpen, setOptionsOpen] = useState<boolean>(false);
  const [summaryOpen, setSummaryOpen] = useState<boolean>(false);
  const [matchResultOpen, setMatchResultOpen] = useState<boolean>(false);
  const [isFixing, setIsFixing] = useState(false);
  const match = game && matchStateOf(game);
  const isEndedMatch = isEndedByHand(match?.result);

  const handleOptionsOpen = (setIndex: number) => {
    loadSetLineup(setIndex);
    setSetIndex(setIndex);
    setIsNewSet(setIndex === game!.sets.length);
    setOptionsOpen(true);
  };

  const startEditing = (setIndex: number) => {
    dispatch(gameActions.closeEntryEdit());
    dispatch(gameActions.initialize({ game: game!, setIndex }));
    setSetIndex(setIndex);
  };

  const handleEditOpen = (setIndex: number) => {
    startEditing(setIndex);
    setSummaryOpen(true);
  };

  const handleFix = (setIndex: number, entryId: string) => {
    startEditing(setIndex);
    const entryIndex = game!.sets[setIndex]!.entries.findIndex(
      ({ id }) => id === entryId,
    );
    dispatch(gameActions.setEditingEntryStatus({ game: game!, entryIndex }));
    setIsFixing(true);
  };

  return (
    <>
      <Accordion type="single" collapsible className="flex flex-col gap-2">
        {game?.sets.map((set, index) => (
          <SetItem
            key={index}
            gameId={gameId}
            set={set}
            setIndex={index}
            handleOptionsOpen={handleOptionsOpen}
            handleEditOpen={handleEditOpen}
            handleFix={handleFix}
            isMatchHandEnded={isEndedMatch}
          />
        ))}
      </Accordion>
      <NewSetButton
        game={game}
        icon={<RiAddLine />}
        onStart={() => handleOptionsOpen(game!.sets.length)}
      >
        新增一局
      </NewSetButton>
      {match && (!match.isOver || isEndedMatch) && (
        <Button
          variant={isEndedMatch ? "outline" : "outline-destructive"}
          size="lg"
          onClick={() => setMatchResultOpen(true)}
        >
          {isEndedMatch ? "恢復比賽" : "結束比賽"}
        </Button>
      )}
      <MatchResultDialog
        gameId={gameId}
        open={matchResultOpen}
        onOpenChange={setMatchResultOpen}
      />
      <Dialog open={optionsOpen} onOpenChange={setOptionsOpen}>
        <SetOptions gameId={gameId} setIndex={setIndex} isNewSet={isNewSet} />
      </Dialog>
      <SetSummaryDrawer
        gameId={gameId}
        setIndex={setIndex}
        open={summaryOpen}
        onOpenChange={setSummaryOpen}
      />
      {(summaryOpen || isFixing) && <EntriesEditDialog gameId={gameId} />}
    </>
  );
};

const SetItem = ({
  gameId,
  set,
  setIndex,
  handleOptionsOpen,
  handleEditOpen,
  handleFix,
  isMatchHandEnded,
}: {
  isMatchHandEnded: boolean;
  gameId: string;
  set: SetView;
  setIndex: number;
  handleOptionsOpen: (setIndex: number) => void;
  handleEditOpen: (setIndex: number) => void;
  handleFix: (setIndex: number, entryId: string) => void;
}) => {
  const router = useRouter();
  const rally = getPreviousRally(set.entries, set.entries.length);
  const isFinished = isSetFinished(set) || isMatchHandEnded;
  const isEarly = isSetEndedEarly(toScoredSet(set));

  return (
    <AccordionItem
      value={setIndex.toString()}
      className="rounded-md border last:border"
    >
      <AccordionTrigger className="flex flex-1 items-center justify-center gap-2 border-0 p-4 hover:bg-muted/50 [&>svg]:size-6">
        <Figure value={rally ? rally.home.score : 0} />
        <span className="flex flex-1 flex-col items-center gap-1 text-lg">
          {`第 ${setIndex + 1} 局`}
          {isEarly && (
            <span className="flex items-center gap-1 text-sm font-normal text-muted-foreground">
              <RiTimerFlashLine aria-hidden className="shrink-0" />
              提前結束的一局
            </span>
          )}
        </span>
        <Figure value={rally ? rally.away.score : 0} />
      </AccordionTrigger>
      <div className="px-2">
        <UnsentNotice
          gameId={gameId}
          setIndex={setIndex}
          onFix={(entryId) => handleFix(setIndex, entryId)}
        />
      </div>
      <AccordionContent className="p-2">
        <div className="grid w-full grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => handleOptionsOpen(setIndex)}>
            <RiMoreLine className="size-6" />
            檢視設定
          </Button>
          {isFinished ? (
            <Button onClick={() => handleEditOpen(setIndex)}>
              <RiListCheck className="size-6" />
              查看紀錄
            </Button>
          ) : (
            <Button
              onClick={() =>
                router.push(`/game/${gameId}/sets/${setIndex}/entry`)
              }
            >
              進入比賽
              <RiArrowRightLine className="size-6" />
            </Button>
          )}
        </div>
      </AccordionContent>
    </AccordionItem>
  );
};
