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
import { useToast } from "@/components/ui/use-toast";
import {
  deriveSetPhase,
  EntryType,
  isManuallyEnded,
  isWinnerCorrectable,
  winnerOf,
  type RallySides,
} from "@/entities/game";
import { useCausePreselection } from "@/hooks/use-cause-preselection";
import { useGame } from "@/hooks/use-data";
import { usePendingWritesContext } from "@/hooks/use-pending-writes";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";
import { gameActions } from "@/lib/features/game/game-slice";
import {
  applyEntry,
  describeResultChange,
  getTeamNames,
  rallyOfDraft,
  type ResultChange,
} from "@/lib/features/game/helpers";
import type { GameView } from "@/lib/features/game/types";
import {
  UNSAVED_TITLE,
  unsavedEditText,
} from "@/lib/features/game/unsaved-edit-text";
import { useAppDispatch, useAppSelector } from "@/lib/redux/hooks";
import { useLayoutEffect, useRef, useState } from "react";

export type SendState = "idle" | "sending" | "unsaved" | "signed-out";

type Question = {
  change: ResultChange;
  isSetReopening: boolean;
};

export const EntriesEdit = ({
  gameId,
  writing,
  onSendChange,
  onReopened,
}: {
  gameId: string;
  writing: boolean;
  onSendChange: (state: SendState) => void;
  onReopened?: () => void;
}) => {
  const dispatch = useAppDispatch();
  const submitEntryDraft = useSubmitEntryDraft(gameId, "editing");
  const { sendNow } = usePendingWritesContext();
  const { toast } = useToast();
  const { isOn: isPreselecting } = useCausePreselection();
  const { game } = useGame(gameId);
  const setIndex = useAppSelector((state) => state.game.setIndex);
  const draft = useAppSelector((state) => state.game.editing.entryDraft);
  const [question, setQuestion] = useState<Question | null>(null);
  const [lastUnsaved, setLastUnsaved] = useState<Question | null>(null);
  const [notSaved, setNotSaved] = useState<string>();
  const [isSending, setIsSending] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const isMounted = useRef(false);
  const isLeaving = useRef(false);

  useLayoutEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      if (isLeaving.current) dispatch(gameActions.closeEntryEdit());
    };
  }, [dispatch]);

  const isSetOpen = (target: GameView) => {
    const set = target.sets[setIndex]!;
    return (
      !isManuallyEnded(target.result) &&
      deriveSetPhase(set, set.entries.length).isSetInProgress
    );
  };

  const questionFor = (rally: RallySides): Question | null => {
    if (!game) return null;
    const { id, seq } = draft;
    const after = applyEntry(game, setIndex, { id, seq, ...rally });
    const change = describeResultChange(game, after);
    if (change) return { change, isSetReopening: isSetOpen(after) };
    const lastRally = game.sets[setIndex]!.entries.findLast(
      ({ type }) => type === EntryType.RALLY,
    );
    return isSetOpen(game) && lastRally?.id === id ? lastUnsaved : null;
  };

  const changesLockedWinner = (rally: RallySides) => {
    const set = game?.sets[setIndex];
    const stored = set?.entries.find(({ id }) => id === draft.id);
    return (
      set !== undefined &&
      stored?.type === EntryType.RALLY &&
      winnerOf(stored) !== winnerOf(rally) &&
      !isWinnerCorrectable(set, stored.id)
    );
  };

  const handleSubmit = () => {
    const rally = rallyOfDraft(draft);
    if (rally && changesLockedWinner(rally)) {
      setPreviewKey((key) => key + 1);
      toast({ ...ERROR_MESSAGES.ENTRY_WINNER_CHANGED, variant: "error" });
      return;
    }
    const next = rally && questionFor(rally);
    if (!next) {
      onSendChange("idle");
      void submitEntryDraft();
      return;
    }
    setPreviewKey((key) => key + 1);
    setNotSaved(undefined);
    setQuestion(next);
  };

  const handleConfirm = async () => {
    const rally = rallyOfDraft(draft);
    if (!question || !rally || isSending) return;
    setIsSending(true);
    onSendChange("sending");
    isLeaving.current = true;
    const result = navigator.onLine
      ? await sendNow(setIndex, {
          type: EntryType.RALLY,
          ...rally,
          id: draft.id,
          seq: draft.seq,
          at: new Date().toISOString(),
        })
      : { status: "offline" as const };
    const text =
      result.status === "saved" ? undefined : unsavedEditText(result);
    if (!isMounted.current) {
      if (text)
        toast({ title: UNSAVED_TITLE, description: text, variant: "error" });
      return;
    }
    if (text) {
      const isSignedOut = result.status === "signed-out";
      isLeaving.current = isSignedOut;
      setIsSending(false);
      setLastUnsaved(question);
      setNotSaved(text);
      onSendChange(isSignedOut ? "signed-out" : "unsaved");
    } else if (question.isSetReopening && onReopened) {
      onReopened();
    } else {
      isLeaving.current = false;
      dispatch(gameActions.closeEntryEdit());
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
            key={previewKey}
            gameId={gameId}
            mode="editing"
            onSubmit={handleSubmit}
          />
        </DialogFooter>
      </div>
      {question && (
        <ResultQuestion
          change={question.change}
          notSaved={notSaved}
          isLoading={isSending}
          loadingText={question.isSetReopening ? "恢復中" : "儲存中"}
          teams={getTeamNames(game)}
          onCancel={() => setQuestion(null)}
          onConfirm={() => void handleConfirm()}
        />
      )}
    </>
  );
};
