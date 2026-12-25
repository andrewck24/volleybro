import { isWindowAddress, titleOfAddress } from "@/lib/page-title";
import { PAGE_TITLES } from "@/lib/page-titles";
import { readdirSync } from "node:fs";
import { join, sep } from "node:path";

const APP_DIR = join(process.cwd(), "src/app");
const ID = "507f1f77bcf86cd799439011";

const pageFiles = readdirSync(APP_DIR, { recursive: true, encoding: "utf8" })
  .map((file) => file.split(sep))
  .filter((segments) => segments.at(-1) === "page.tsx")
  .map((segments) => segments.slice(0, -1));

const addressPatternOf = (segments: string[]) =>
  `/${segments
    .filter((segment) => !/^@|^\(.*\)$/.test(segment))
    .map((segment) => segment.replace(/^\(\.+\)/, ""))
    .join("/")}`;

const isCatchAll = (segments: string[]) =>
  segments.some((segment) => segment.startsWith("[..."));

const patternsOf = (files: string[][]) => [
  ...new Set(files.filter((file) => !isCatchAll(file)).map(addressPatternOf)),
];

const sampleOf = (pattern: string) => pattern.replace(/\[[^\]]+\]/g, ID);

describe("page titles", () => {
  it("names every page address", () => {
    expect(patternsOf(pageFiles).sort()).toEqual(
      Object.keys(PAGE_TITLES).sort(),
    );
  });

  it("treats exactly the intercepted addresses as windows", () => {
    const windows = patternsOf(
      pageFiles.filter((file) => file.includes("@modal")),
    );

    expect(windows).not.toHaveLength(0);
    for (const pattern of Object.keys(PAGE_TITLES)) {
      expect([pattern, isWindowAddress(sampleOf(pattern))]).toEqual([
        pattern,
        windows.includes(pattern),
      ]);
    }
  });

  it.each([
    ["/", "VolleyBro"],
    ["/auth/sign-in", "登入 | VolleyBro"],
    ["/home", "首頁 | VolleyBro"],
    ["/team", "球隊 | VolleyBro"],
    ["/team/new", "建立球隊 | VolleyBro"],
    [`/team/${ID}`, "球隊 | VolleyBro"],
    [`/team/${ID}/edit`, "編輯球隊 | VolleyBro"],
    [`/team/${ID}/lineup`, "陣容設定 | VolleyBro"],
    [`/team/${ID}/players/new`, "新增球員 | VolleyBro"],
    [`/team/${ID}/players/${ID}`, "球員資料 | VolleyBro"],
    [`/team/${ID}/players/${ID}/edit`, "編輯球員 | VolleyBro"],
    [`/game/${ID}`, "賽事總覽 | VolleyBro"],
    [`/game/${ID}/sets`, "各局紀錄 | VolleyBro"],
    [`/game/${ID}/sets/0/entry`, "比賽紀錄 | VolleyBro"],
    [`/team/${ID}/nowhere`, "找不到這個頁面 | VolleyBro"],
    ["/nowhere", "找不到這個頁面 | VolleyBro"],
  ])("titles %s as %s", (address, title) => {
    expect(titleOfAddress(address)).toBe(title);
  });
});
