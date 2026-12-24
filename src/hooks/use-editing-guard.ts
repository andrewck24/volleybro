"use client";
import { useToast } from "@/components/ui/use-toast";
import { messageForReason } from "@/lib/api/error-toast";
import { gameActions } from "@/lib/features/game/game-slice";
import {
  isBlockedSet,
  isPendingWrite,
  isRejectedWrite,
  unscheduledWrite,
} from "@/lib/features/game/pending-writes";
import type {
  PendingEntry,
  PendingWritesState,
} from "@/lib/features/game/types";
import { useAppDispatch, useAppSelector } from "@/lib/redux/hooks";

const UNSAVED_EDIT_TITLE = "編輯未儲存";

export const refusedWriteAdvice = (
  { lastError, isEdit }: PendingEntry,
  place = "",
): string => {
  const refusal = messageForReason(lastError?.reason ?? "").title;
  const advice =
    isEdit === true ? "捨棄這筆修改。" : "修正這一球，之後的紀錄才會送出。";
  return `${refusal}，請${place}${advice}`;
};

const unsavedEditDescription = (
  state: PendingWritesState,
  write: PendingEntry,
): string => {
  if (isRejectedWrite(write)) return refusedWriteAdvice(write, "在紀錄列表");
  if (isBlockedSet(state, write.gameId, write.setIndex))
    return "這一局有一球沒有存進伺服器，修正那一球之後，這筆修改才會送出。";
  return "這筆逐球紀錄的修改沒有送出成功，之後可以在紀錄列表重試。";
};

export function useEditingGuard() {
  const dispatch = useAppDispatch();
  const { toast } = useToast();
  const editWriteKey = useAppSelector(
    (state) => state.game.editing.editWriteKey,
  );
  const pendingWrites = useAppSelector((state) => state.pendingWrites);

  const writing = isPendingWrite(pendingWrites, editWriteKey);
  const failedWrite = unscheduledWrite(pendingWrites, editWriteKey);
  const failed = failedWrite !== undefined;

  const guardDismiss = (details: { cancel: () => void }) => {
    if (writing) details.cancel();
  };

  const leaveEditing = () => {
    if (writing) return;
    if (failedWrite) {
      toast({
        title: UNSAVED_EDIT_TITLE,
        description: unsavedEditDescription(pendingWrites, failedWrite),
        variant: "error",
      });
    }
    dispatch(gameActions.closeEntryEdit());
  };

  return { writing, failed, guardDismiss, leaveEditing };
}
