import { messageForReason } from "@/lib/api/error-toast";
import type { DirectSendResult } from "@/lib/features/game/pending-writes/queue";

export type UnsavedEdit =
  | Exclude<DirectSendResult, { status: "saved" }>
  | { status: "offline" };

export const UNSAVED_TITLE = "尚未儲存";

const RESEND = "請確認連線後再送出一次。";

const TEXT = {
  offline: `目前沒有網路，這次修改沒有儲存。${RESEND}`,
  unreachable: `無法連上伺服器，這次修改沒有儲存。${RESEND}`,
  blocked:
    "這一局有一球沒有存進伺服器，這次修改沒有儲存。請先在紀錄列表修正那一球。",
  "signed-out": "登入逾期，這次修改沒有儲存。請重新登入後再修改一次。",
};

export const unsavedEditText = (unsaved: UnsavedEdit): string => {
  if (unsaved.status !== "refused") return TEXT[unsaved.status];
  const { title, description } = messageForReason(unsaved.reason);
  return `${title}，這次修改沒有儲存。${description}。`;
};
