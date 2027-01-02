"use client";
import { InlineReadErrorVisibility } from "@/components/custom/error/read-error-context";
import { NavigationBar } from "@/components/layout/nav";
import { tabRoutes } from "@/components/layout/remembered-tab-routes";
import { useActiveTeamId } from "@/hooks/use-data";
import { SPRING_OVERFLOW_PX } from "@/hooks/use-pull-to-refresh";
import { parentPageOf } from "@/lib/parent-page";
import { cn } from "@/lib/utils";
import { usePathname, useRouter } from "next/navigation";
import {
  startTransition,
  useEffect,
  useLayoutEffect,
  useOptimistic,
  useRef,
  useState,
} from "react";

export type Tab = "home" | "team" | "notifications" | "user";

const TAB_ORDER: Tab[] = ["home", "team", "notifications", "user"];

function resolveTabFromPath(path: string): Tab {
  if (path.startsWith("/team")) return "team";
  if (path.startsWith("/notifications")) return "notifications";
  if (path.startsWith("/user")) return "user";
  return "home";
}

function getTabRoot(tab: Tab, teamId?: string): string {
  return tab === "team" && teamId ? `/team/${teamId}` : `/${tab}`;
}

const scrollPositions = new Map<string, number>();

type ShownPages = {
  routes: Partial<Record<Tab, string>>;
  arrival: { tab: Tab; path: string; isNew: boolean };
  unplaced: Tab[];
};

function showPage(
  routes: ShownPages["routes"],
  unplaced: Tab[],
  path: string,
): ShownPages {
  const tab = resolveTabFromPath(path);
  const from = routes[tab];
  return {
    routes: { ...routes, [tab]: path },
    unplaced: unplaced.filter((other) => other !== tab),
    arrival: {
      tab,
      path,
      isNew:
        from !== undefined &&
        from !== path &&
        parentPageOf(from)?.href !== path,
    },
  };
}

function routeOfTab(
  routes: ShownPages["routes"],
  tab: Tab,
  teamId?: string,
): string {
  const route = tab === "team" ? tabRoutes.team : routes[tab];
  return route && route !== "/team" ? route : getTabRoot(tab, teamId);
}

function focusScrollArea(area: HTMLDivElement | null | undefined) {
  if (!area) return;
  const held = document.activeElement;
  const isFree =
    !held ||
    held === document.body ||
    held.closest("[data-tab-bar]") !== null ||
    (held.closest("[data-tab-scroll]") ?? area) !== area;
  if (isFree) area.focus({ preventScroll: true });
}

export type TabContainerProps = {
  home: React.ReactNode;
  notifications: React.ReactNode;
  user: React.ReactNode;
  team: React.ReactNode;
};

export type TabSwitchProps = {
  activeTab: Tab;
  onTabSwitch: (tab: Tab) => void;
};

export const TabContainer = ({
  home,
  notifications,
  user,
  team,
}: TabContainerProps) => {
  const pathname = usePathname();
  const router = useRouter();
  const pathTab = resolveTabFromPath(pathname);
  const [activeTab, setActiveTab] = useOptimistic(pathTab);
  const { teamId, isLoading: isTeamLoading } = useActiveTeamId();
  const scrollAreas = useRef<Partial<Record<Tab, HTMLDivElement | null>>>({});

  const [shown, setShown] = useState(() =>
    showPage(tabRoutes, Object.keys(tabRoutes) as Tab[], pathname),
  );
  if (shown.routes[pathTab] !== pathname || shown.unplaced.includes(pathTab)) {
    setShown(showPage(shown.routes, shown.unplaced, pathname));
  }

  useLayoutEffect(() => {
    tabRoutes[pathTab] = pathname;
  }, [pathTab, pathname]);

  useLayoutEffect(() => {
    const { tab, path, isNew } = shown.arrival;
    const area = scrollAreas.current[tab];
    if (area) area.scrollTop = isNew ? 0 : (scrollPositions.get(path) ?? 0);
  }, [shown.arrival]);

  useLayoutEffect(() => {
    focusScrollArea(scrollAreas.current[activeTab]);
  }, [activeTab, shown.arrival]);

  useEffect(() => {
    for (const tab of TAB_ORDER) {
      if (tab === pathTab) continue;
      const route = routeOfTab(shown.routes, tab, teamId);
      if (route === "/team" && isTeamLoading) continue;
      router.prefetch(route, { kind: "full" });
    }
  }, [pathTab, shown.routes, teamId, isTeamLoading, router]);

  const switchTab: TabSwitchProps["onTabSwitch"] = (newTab) => {
    if (newTab === activeTab) {
      const root = getTabRoot(newTab, teamId);
      focusScrollArea(scrollAreas.current[newTab]);
      for (const path of scrollPositions.keys()) {
        if (resolveTabFromPath(path) === newTab) scrollPositions.delete(path);
      }
      if (pathname === root) {
        scrollAreas.current[newTab]?.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        router.replace(root, { scroll: false });
      }
      return;
    }

    startTransition(() => {
      setActiveTab(newTab);
      router.replace(routeOfTab(shown.routes, newTab, teamId), {
        scroll: false,
      });
    });
  };

  const slots: Record<Tab, React.ReactNode> = {
    home,
    team,
    notifications,
    user,
  };

  return (
    <>
      <div className="md:[--page-inset-start:var(--nav-rail-width)]">
        {TAB_ORDER.map((tab) => (
          <div
            key={tab}
            ref={(area) => {
              scrollAreas.current[tab] = area;
            }}
            data-tab-scroll={tab}
            data-testid={`tab-scroll-${tab}`}
            tabIndex={-1}
            onScroll={(event) => {
              const path = shown.routes[tab];
              if (path) {
                scrollPositions.set(path, event.currentTarget.scrollTop);
              }
            }}
            className={cn(
              "h-dvh [scrollbar-gutter:stable] overflow-y-auto overscroll-y-contain bg-background outline-hidden",
              activeTab === tab ? "block" : "hidden",
            )}
          >
            <div
              className="mx-auto w-full max-w-page pt-[calc(env(safe-area-inset-top)+var(--header-height))] pr-[env(safe-area-inset-right)] pb-[calc(env(safe-area-inset-bottom)+5rem)] pl-[env(safe-area-inset-left)] md:pb-[calc(env(safe-area-inset-bottom)+0.5rem)] md:pl-[calc(env(safe-area-inset-left)+var(--page-inset-start))] pointer-coarse:min-h-[calc(100%+var(--spring-overflow))]"
              style={
                {
                  "--spring-overflow": `${SPRING_OVERFLOW_PX}px`,
                } as React.CSSProperties
              }
            >
              <InlineReadErrorVisibility.Provider value={activeTab === tab}>
                {slots[tab]}
              </InlineReadErrorVisibility.Provider>
            </div>
          </div>
        ))}
      </div>
      <NavigationBar activeTab={activeTab} onTabSwitch={switchTab} />
    </>
  );
};
