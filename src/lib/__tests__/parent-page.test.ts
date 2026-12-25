import { parentPageOf } from "@/lib/parent-page";

const id = "507f1f77bcf86cd799439011";

describe("parentPageOf", () => {
  it.each([
    [`/game/${id}/sets/9/entry`, `/game/${id}`, "回到比賽總覽"],
    [`/team/${id}/schedule`, `/team/${id}`, "回到隊伍首頁"],
    ["/user/theme", "/user", "回到設定"],
    ["/notifications/92", "/notifications", "回到通知"],
  ])("leads from %s to %s", (pathname, href, label) => {
    expect(parentPageOf(pathname)).toEqual({ href, label });
  });

  it.each([
    "/",
    "/abc/def",
    "/user",
    "/game",
    `/game/${id}`,
    `/team/${id}/`,
    "/game/not-an-id/sets",
    "/team/new/players",
  ])("offers no parent for %s", (pathname) => {
    expect(parentPageOf(pathname)).toBeUndefined();
  });
});
