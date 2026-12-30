import { overviewAddress } from "@/lib/match-address";
import { OBJECT_ID_RE } from "@/shared/object-id";

export type PageLink = { href: string; label: string };

export function parentPageOf(pathname: string): PageLink | undefined {
  const [section, id, ...rest] = pathname.split("/").filter(Boolean);
  if (!id) return undefined;
  if (section === "user") return { href: "/user", label: "回到設定" };
  if (section === "notifications")
    return { href: "/notifications", label: "回到通知" };

  if (!rest.length || !OBJECT_ID_RE.test(id)) return undefined;
  if (section === "game")
    return { href: overviewAddress(id), label: "回到比賽總覽" };
  if (section === "team") return { href: `/team/${id}`, label: "回到隊伍首頁" };
  return undefined;
}
