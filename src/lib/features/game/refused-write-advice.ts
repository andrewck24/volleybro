import { messageForReason } from "@/lib/api/error-toast";
import type { PendingEntry } from "@/lib/features/game/types";

export const refusedWriteAdvice = (
  { lastError, isEdit }: PendingEntry,
  place = "",
): string => {
  const refusal = messageForReason(lastError?.reason ?? "").title;
  const advice =
    isEdit === true ? "捨棄這筆修改。" : "修正這一球，之後的紀錄才會送出。";
  return `${refusal}，請${place}${advice}`;
};
