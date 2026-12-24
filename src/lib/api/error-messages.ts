import {
  AuthReason,
  CommonReason,
  GameReason,
  PlayerReason,
} from "@/entities/errors";

export type ErrorMessage = { title: string; description: string };

type ClassKey =
  | "SESSION_EXPIRED"
  | "CONNECTION_ERROR"
  | "SERVER_ERROR"
  | "ACCOUNT_LOOKUP_SERVER_ERROR"
  | "LATER_SUBSTITUTION_INVALID"
  | "UNKNOWN";

type AbsorbedReason = (typeof ABSORBED_REASONS)[number];
type ReasonKey = Exclude<
  AuthReason | CommonReason | GameReason | PlayerReason,
  AbsorbedReason
>;

type CatalogueKey = ClassKey | ReasonKey;

const ABSORBED_REASONS = [
  AuthReason.SESSION_REQUIRED,
  AuthReason.INVALID_SESSION,
  AuthReason.USER_NOT_FOUND,
  CommonReason.UNHANDLED_ERROR,
] as const;

export type ErrorPageState =
  | "pageNotFound"
  | "dataNotFound"
  | "connection"
  | "server"
  | "signInFailed"
  | "unexpected";

export const ERROR_PAGE_MESSAGES: Record<ErrorPageState, ErrorMessage> = {
  pageNotFound: {
    title: "找不到這個頁面",
    description: "網址可能有誤，或頁面已經移除。",
  },
  dataNotFound: {
    title: "找不到這筆資料",
    description: "資料可能已經刪除，或你沒有查看權限。",
  },
  connection: {
    title: "無法連線到伺服器",
    description: "請檢查網路連線，然後再試一次。",
  },
  server: {
    title: "伺服器暫時無法回應",
    description: "請稍後再試一次。",
  },
  signInFailed: {
    title: "登入沒有完成",
    description: "請重新登入。如果持續失敗，請換一個帳號。",
  },
  unexpected: {
    title: "發生錯誤",
    description: "請再試一次。已保存的紀錄不會受影響。",
  },
};

export const ERROR_MESSAGES: Record<CatalogueKey, ErrorMessage> = {
  SESSION_EXPIRED: { title: "登入逾期", description: "請重新登入" },
  LATER_SUBSTITUTION_INVALID: {
    title: "這次修改會讓比分 {home}:{away} 時的換人無效",
    description: "請調整換上或換下的球員，或先修改後面的換人",
  },
  CONNECTION_ERROR: {
    title: "連線異常",
    description: "目前無法完成連線，請稍後再試；若問題持續，請確認網路連線。",
  },
  SERVER_ERROR: {
    title: "哎呀，發球掛網！",
    description: "伺服器暫時無法處理你的請求，請稍後再試一次",
  },
  ACCOUNT_LOOKUP_SERVER_ERROR: {
    title: "無法查詢這個帳號",
    description: "伺服器暫時無法處理，請稍後再試一次。",
  },
  UNKNOWN: {
    title: "發生未預期的錯誤",
    description: "請重新整理頁面後再試一次，若問題持續請聯繫我們",
  },
  RESOURCE_NOT_FOUND: {
    title: "找不到資料",
    description: "這筆資料可能已被刪除，請重新整理後再試",
  },
  INVALID_INPUT: {
    title: "有欄位需要修正",
    description: "請確認標示的欄位後再送出",
  },
  OWNER_CANNOT_LEAVE: {
    title: "擁有者無法離開隊伍",
    description: "請先把擁有權移轉給其他成員，再離開",
  },
  NOT_PLAYER_OWNER: {
    title: "無法代替他人離開",
    description: "你只能讓自己離開隊伍",
  },
  MEMBERSHIP_CHANGED: {
    title: "隊伍成員身分已變更",
    description: "請重新整理，確認目前的成員身分",
  },
  NOT_TEAM_OWNER: {
    title: "只有擁有者可以移轉",
    description: "移轉擁有者身分需要目前的擁有者操作",
  },
  TARGET_NOT_IN_TEAM: {
    title: "對方不在這支隊伍",
    description: "只能把擁有權移轉給隊上的成員",
  },
  TARGET_NOT_MEMBER: {
    title: "對方尚未加入",
    description: "受邀者要先接受邀請，才能成為擁有者",
  },
  TARGET_ALREADY_OWNER: {
    title: "你已經是擁有者",
    description: "移轉擁有權請指定其他成員",
  },
  TARGET_IS_OWNER: {
    title: "擁有者無法被變更或刪除",
    description: "擁有權只能由擁有者本人移轉給其他成員",
  },
  TARGET_IS_SELF: {
    title: "無法對自己的球員操作",
    description: "要離開這支隊伍，請使用離開隊伍",
  },
  TARGET_ROLE_CHANGED: {
    title: "成員角色剛被變更",
    description: "請重新整理後再試一次",
  },
  TARGET_NOT_LINKED: {
    title: "這位球員沒有帳號",
    description: "先邀請對方加入，才能設定角色",
  },
  PLAYER_NOT_FOUND: {
    title: "找不到這位球員",
    description: "對方可能已離開隊伍，請重新整理後再試",
  },
  INSUFFICIENT_ROLE: {
    title: "權限不足",
    description: "你的身份無法執行這項操作",
  },
  NOT_TEAM_MEMBER: {
    title: "沒有這支隊伍的權限",
    description: "你不是這支隊伍的成員",
  },
  NOT_RECIPIENT: {
    title: "這封邀請不是給你的",
    description: "只有收到邀請的人可以回覆",
  },
  ALREADY_INVITED: {
    title: "已經邀請過了",
    description: "對方還沒回覆這封邀請",
  },
  ALREADY_MEMBER: {
    title: "對方已經在隊上",
    description: "不需要重複邀請",
  },
  ALREADY_ON_ROSTER: {
    title: "對方已在名單上",
    description: "這個 email 的擁有者已經是隊上的球員或受邀者",
  },
  NOT_INVITED: {
    title: "這封邀請已失效",
    description: "它可能已被取消，或已經處理過了",
  },
  DUPLICATE_RESOURCE: {
    title: "資料重複",
    description: "這筆資料已經存在",
  },
  GAME_NOT_FOUND: {
    title: "找不到這場比賽",
    description: "它可能已被刪除，請回到比賽列表確認",
  },
  STALE_LINEUP: {
    title: "名單已變動",
    description: "這位球員已不在出賽名單中，請重新整理後再試",
  },
  INVALID_SUBSTITUTION: {
    title: "換人與目前陣容不符",
    description: "被換下的球員不在場上，或換上的球員不在替補席",
  },
  ENTRY_SEQ_CHANGED: {
    title: "這筆紀錄的順序無法更動",
    description: "請重新整理後再試",
  },
  ENTRY_TYPE_CHANGED: {
    title: "這筆紀錄的類型無法變更",
    description: "換人只能修改換上與換下的球員，得分紀錄也不能改成換人",
  },
  ENTRY_WINNER_CHANGED: {
    title: "目前無法變更這一球的得分方",
    description: "動作與球員仍可修改，但這一球得分的一方不能更動",
  },
  TARGET_SCORE_CHANGED: {
    title: "目標分數剛被變更",
    description: "請確認目前的目標分數後再儲存",
  },
  SCORING_CHANGED: {
    title: "賽制剛被變更",
    description: "請確認目前的賽制後再儲存",
  },
  RESULT_CHANGED: {
    title: "結果剛被變更",
    description: "請確認目前的結果後再儲存",
  },
  UNLISTED_SET: {
    title: "還有未結束的局",
    description: "請確認列出的每一局勝負後，再按一次完成",
  },
  SET_COUNT_BELOW_STARTED: {
    title: "已開始的局數超過這個賽制",
    description: "請選擇局數足夠的賽制",
  },
  SET_NOT_FOUND: {
    title: "找不到這一局",
    description: "比賽資料可能已變動，請重新整理後再試",
  },
  INVALID_EMAIL: {
    title: "email 格式不正確",
    description: "請確認拼字後再試一次",
  },
};
