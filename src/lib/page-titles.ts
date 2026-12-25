export const WINDOW_TITLES: Record<string, string> = {
  "/team/new": "建立球隊",
  "/team/[teamId]/edit": "編輯球隊",
  "/team/[teamId]/lineup": "陣容設定",
  "/team/[teamId]/players/new": "新增球員",
  "/team/[teamId]/players/[playerId]/edit": "編輯球員",
};

export const PAGE_TITLES: Record<string, string> = {
  "/": "",
  "/auth/error": "登入",
  "/auth/sign-in": "登入",
  "/home": "首頁",
  "/notifications": "通知",
  "/user": "設定",
  "/user/invitations": "邀請",
  "/team": "球隊",
  ...WINDOW_TITLES,
  "/team/[teamId]": "球隊",
  "/team/[teamId]/players/[playerId]": "球員資料",
  "/game/[gameId]": "賽事總覽",
  "/game/[gameId]/sets": "各局紀錄",
  "/game/[gameId]/sets/[setIndex]/entry": "比賽紀錄",
};
