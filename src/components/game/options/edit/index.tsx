"use client";
import { GameCourt } from "@/components/game/court";
import { GamePanel } from "@/components/game/panel";
import { getEntryProgress } from "@/components/game/panel/entry-progress";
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
import {
  EntryType,
  deriveSetPhase,
  isEndedByHand,
  type EntryIdentity,
} from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import {
  applyEntry,
  describeResultChange,
  getTeamNames,
  matchStateOf,
  type ResultChange,
} from "@/lib/features/game/helpers";
import type { RallyView } from "@/lib/features/game/types";
import { useAppSelector } from "@/lib/redux/hooks";
import { useState } from "react";

export const EntriesEdit = ({
  gameId,
  writing,
  onReopened,
}: {
  gameId: string;
  writing: boolean;
  onReopened?: () => void;
}) => {
  const submitEntryDraft = useSubmitEntryDraft(gameId, "editing");
  const { game } = useGame(gameId);
  const setIndex = useAppSelector((state) => state.game.setIndex);
  const draft = useAppSelector((state) => state.game.editing.entryDraft);
  const [question, setQuestion] = useState<{
    change: ResultChange;
    reopensSet: boolean;
    reopensMatch: boolean;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancelCount, setCancelCount] = useState(0);

  const askOrSubmit = () => {
    if (game && getEntryProgress(draft).submittable) {
      const after = applyEntry(game, setIndex, {
        ...(draft as RallyView & EntryIdentity),
        type: EntryType.RALLY,
      } as RallyView & EntryIdentity);
      const change = describeResultChange(game, after);
      if (change) {
        const before = game.sets[setIndex]!;
        const set = after.sets[setIndex]!;
        const reopensSet =
          (isEndedByHand(game.result) ||
            !deriveSetPhase(before, before.entries.length).isSetInProgress) &&
          !isEndedByHand(after.result) &&
          deriveSetPhase(set, set.entries.length).isSetInProgress;
        setQuestion({
          change,
          reopensSet,
          reopensMatch:
            matchStateOf(game).isOver && !matchStateOf(after).isOver,
        });
        return;
      }
    }
    void submitEntryDraft();
  };

  const confirm = async () => {
    if (!question || submitting || writing) return;
    setSubmitting(true);
    try {
      const result = await submitEntryDraft();
      if (result?.status === "edited" && question.reopensSet) onReopened?.();
    } finally {
      setQuestion(null);
      setSubmitting(false);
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
        <GamePanel gameId={gameId} mode="editing" className="pb-0" />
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
          loading={submitting || writing}
          loadingText={
            question.reopensSet || question.reopensMatch ? "恢復中" : "儲存中"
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
