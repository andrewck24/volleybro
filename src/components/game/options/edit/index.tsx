"use client";
import { GameCourt } from "@/components/game/court";
import { GamePanel } from "@/components/game/panel";
import { useSubmitEntryDraft } from "@/components/game/panel/moves/oppo";
import { GamePreview } from "@/components/game/preview";
import { ResultQuestion } from "@/components/game/settings/setting-question";
import {
  DialogCloseButton,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { deriveSetPhase, isManuallyEnded } from "@/entities/game";
import { useCausePreselection } from "@/hooks/use-cause-preselection";
import { useGame } from "@/hooks/use-data";
import {
  applyEntry,
  describeResultChange,
  getTeamNames,
  matchStateOf,
  rallyOfDraft,
  type ResultChange,
} from "@/lib/features/game/helpers";
import { useAppSelector } from "@/lib/redux/hooks";
import { useEffect, useRef, useState } from "react";

export const EntriesEdit = ({
  gameId,
  writing,
  onReopened,
}: {
  gameId: string;
  writing: boolean;
  onReopened?: () => void;
}) => {
  const isMounted = useRef(false);
  const isSetReopening = useRef(false);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);
  const submitEntryDraft = useSubmitEntryDraft(gameId, "editing", () => {
    if (isMounted.current && isSetReopening.current) onReopened?.();
  });
  const { isOn: isPreselecting } = useCausePreselection();
  const { game } = useGame(gameId);
  const setIndex = useAppSelector((state) => state.game.setIndex);
  const draft = useAppSelector((state) => state.game.editing.entryDraft);
  const [question, setQuestion] = useState<{
    change: ResultChange;
    isSetReopening: boolean;
    isMatchReopening: boolean;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cancelCount, setCancelCount] = useState(0);

  const askOrSubmit = () => {
    const rally = rallyOfDraft(draft);
    if (game && rally) {
      const after = applyEntry(game, setIndex, {
        id: draft.id,
        seq: draft.seq,
        ...rally,
      });
      const change = describeResultChange(game, after);
      if (change) {
        const before = game.sets[setIndex]!;
        const set = after.sets[setIndex]!;
        const isSetReopening =
          (isManuallyEnded(game.result) ||
            !deriveSetPhase(before, before.entries.length).isSetInProgress) &&
          !isManuallyEnded(after.result) &&
          deriveSetPhase(set, set.entries.length).isSetInProgress;
        setQuestion({
          change,
          isSetReopening,
          isMatchReopening:
            matchStateOf(game).isOver && !matchStateOf(after).isOver,
        });
        return;
      }
    }
    void submitEntryDraft();
  };

  const confirm = async () => {
    if (!question || isSubmitting || writing) return;
    isSetReopening.current = question.isSetReopening;
    setIsSubmitting(true);
    try {
      await submitEntryDraft();
    } finally {
      setQuestion(null);
      setIsSubmitting(false);
      setCancelCount((count) => count + 1);
    }
  };

  return (
    <>
      <DialogHeader leading={<DialogCloseButton disabled={writing} />}>
        <DialogTitle>編輯逐球紀錄</DialogTitle>
        <DialogDescription srOnly>逐球紀錄編輯頁面</DialogDescription>
      </DialogHeader>
      <div className="flex min-h-0 flex-1 flex-col gap-1">
        <GameCourt gameId={gameId} mode="editing" />
        <GamePanel
          gameId={gameId}
          mode="editing"
          className="pb-0"
          isPreselecting={isPreselecting}
        />
        <DialogFooter className="shrink-0 pt-0">
          <GamePreview
            key={cancelCount}
            gameId={gameId}
            mode="editing"
            onSubmit={askOrSubmit}
          />
        </DialogFooter>
      </div>
      {question && (
        <ResultQuestion
          change={question.change}
          loading={isSubmitting || writing}
          loadingText={
            question.isSetReopening || question.isMatchReopening
              ? "恢復中"
              : "儲存中"
          }
          teams={getTeamNames(game)}
          onCancel={() => {
            setQuestion(null);
            setCancelCount((count) => count + 1);
          }}
          onConfirm={() => void confirm()}
        />
      )}
    </>
  );
};
