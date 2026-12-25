export const COPY = {
  heroTitle: [
    ["收起紙本", "計分表，"],
    ["用手機記下", "每一球"],
  ] as const,
  heroDesc: "記下得失分動作與比賽中的換人，比賽結束就能直接查看技術統計。",
  heroNote: "免費使用，無須從應用程式商店下載。",
  recordTitle: ["一隻手，", "就能完成記錄"],
  recordLead:
    "選好球員與動作，確認後即可送出。支援離線記錄，恢復連線後自動同步。",
  statsTitle: ["看得出分數", "是怎麼來的"],
  statsLead: "除了每局比分，還能查看各項技術的得失分，以及完整的逐球紀錄。",
  supportTitle: "球隊與比賽管理",
  ctaTitle: ["下一場比賽，", "從第一球開始記"],
  ctaLead: "免費使用。用 Google 帳號登入，建好球隊就能開始記錄。",
};

export const STEPS = [
  { title: "選擇球員", body: "點選場上球員的背號。" },
  { title: "我方動作", body: "記下攻擊、攔網、接發等得失分動作。" },
  { title: "對方動作", body: "選擇對方的得失分動作。" },
  { title: "確認並送出", body: "確認這一球的內容，送出後就能記下一球。" },
];

export type Feature = { title: string; body: string; dev?: boolean };

export const SUPPORTING_FEATURES: Feature[] = [
  { title: "建立球隊", body: "輸入隊名，建立自己的球隊。" },
  { title: "邀請隊友", body: "搜尋使用者，邀請隊友加入球隊。" },
  { title: "角色權限", body: "依擁有者、管理員與一般成員的角色分配權限。" },
  { title: "每場陣容", body: "為每場比賽安排先發球員、場上位置與自由球員。" },
  {
    title: "記錯不用怕",
    body: "點開已記錄的一球就能修改，也能查看記錄者與記錄時間。",
  },
  {
    title: "加入主畫面",
    body: "從手機主畫面直接開啟，全螢幕使用。",
  },
  {
    title: "球員數據與進階圖表",
    body: "查看球員跨場次的各項技術數據與進階圖表。",
    dev: true,
  },
  {
    title: "多裝置同時記錄",
    body: "多支手機可共同記錄比賽，隊友也能即時查看。",
    dev: true,
  },
];

export const LINKS = {
  author: "https://www.linkedin.com/in/li-wei-tseng-andrew/",
  github: "https://github.com/andrewck24/volleybro",
  feedback: "https://github.com/andrewck24/volleybro/discussions",
};

const MOVE_TEXT = [
  "發球",
  "發球",
  "攔網",
  "攔網",
  "攻擊",
  "攻擊",
  "接發",
  "防守",
  "二傳",
];
const FIRST_OPPONENT_ERROR_MOVE_NUM = MOVE_TEXT.length;
export const moveLabel = (num: number, win: boolean) =>
  num >= FIRST_OPPONENT_ERROR_MOVE_NUM
    ? "對方失誤"
    : `${MOVE_TEXT[num]}${win ? "得分" : "失分"}`;

export const BTN_PRIMARY =
  "bg-primary font-semibold text-primary-foreground shadow-md hover:bg-primary/90";
export const BTN_CARD =
  "bg-foreground font-semibold text-background shadow-md hover:bg-foreground/90";
export const GLASS_PILL =
  "bg-background/94 text-foreground shadow-lg ring-foreground/10 backdrop-blur-sm";
