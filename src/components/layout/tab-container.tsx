"use client";
import {
  CoveredByWindow,
  InlineReadErrorVisibility,
} from "@/components/custom/error/read-error-context";
import { NavigationBar } from "@/components/layout/nav";
import { useActiveTeamId } from "@/hooks/use-data";
import { isWindowAddress } from "@/lib/page-title";
import { cn } from "@/lib/utils";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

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

export type TabContainerProps = {
  home: React.ReactNode;
  notifications: React.ReactNode;
  user: React.ReactNode;
  team: React.ReactNode;
  modal?: React.ReactNode;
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
  modal,
}: TabContainerProps) => {
  const pathname = usePathname();
  const router = useRouter();
  const [pendingTab, setPendingTab] = useState<Tab | null>(null);
  const [memory, setMemory] = useState<{
    page?: string;
    byTab: Partial<Record<Tab, string>>;
  }>({ byTab: {} });
  if (!isWindowAddress(pathname) && pathname !== memory.page) {
    setMemory({
      page: pathname,
      byTab: { ...memory.byTab, [resolveTabFromPath(pathname)]: pathname },
    });
  }
  const page = memory.page ?? getTabRoot(resolveTabFromPath(pathname));
  const activeTab = pendingTab ?? resolveTabFromPath(page);
  const { teamId } = useActiveTeamId();
  const scrollPositions = useRef<Record<string, number>>({});
  const prevPathRef = useRef<string>(page);
  const transitionTargetTabRef = useRef<Tab | null>(null);
  const currentPathTabRef = useRef<Tab | null>(null);
  const pendingScrollRestoreRef = useRef<{ path: string; y: number } | null>(
    null,
  );

  const clearPendingTab = (targetTab: Tab) => {
    transitionTargetTabRef.current = null;
    requestAnimationFrame(() => {
      setPendingTab((prev) => (prev === targetTab ? null : prev));
    });
  };

  useEffect(() => {
    const prev = prevPathRef.current;
    const tab = resolveTabFromPath(page);
    currentPathTabRef.current = tab;

    if (pendingScrollRestoreRef.current?.path === page) {
      window.scrollTo({
        top: pendingScrollRestoreRef.current.y,
        behavior: "instant",
      });
      pendingScrollRestoreRef.current = null;
    }

    if (transitionTargetTabRef.current === tab) clearPendingTab(tab);

    if (prev === page) return;
    prevPathRef.current = page;
    if (resolveTabFromPath(prev) !== tab) return;
    scrollPositions.current[prev] = window.scrollY;
    window.scrollTo({
      top: scrollPositions.current[page] ?? 0,
      behavior: "instant",
    });
  }, [page]);

  const switchTab: TabSwitchProps["onTabSwitch"] = useCallback(
    (newTab) => {
      if (newTab === activeTab) {
        const root = getTabRoot(newTab, teamId);
        for (const key of Object.keys(scrollPositions.current)) {
          if (resolveTabFromPath(key) === newTab)
            delete scrollPositions.current[key];
        }
        setMemory((current) => ({
          ...current,
          byTab: { ...current.byTab, [newTab]: undefined },
        }));

        if (page === root) {
          window.scrollTo({ top: 0, behavior: "smooth" });
        } else {
          router.replace(root, { scroll: false });
          window.scrollTo({ top: 0, behavior: "instant" });
        }
        return;
      }

      scrollPositions.current[page] = window.scrollY;

      const direction =
        TAB_ORDER.indexOf(newTab) > TAB_ORDER.indexOf(activeTab)
          ? "forward"
          : "backward";
      document.documentElement.dataset.direction = direction;

      const remembered = memory.byTab[newTab];
      const route =
        remembered && remembered !== getTabRoot(newTab)
          ? remembered
          : getTabRoot(newTab, teamId);
      const targetY = scrollPositions.current[route] ?? 0;

      if (typeof document.startViewTransition === "function") {
        pendingScrollRestoreRef.current = null;
        transitionTargetTabRef.current = newTab;
        const transition = document.startViewTransition(() => {
          flushSync(() => setPendingTab(newTab));
          window.scrollTo({ top: targetY, behavior: "instant" });
          return router.replace(route, { scroll: false });
        });
        transition.finished.then(() => {
          const targetTab = transitionTargetTabRef.current;
          if (targetTab && currentPathTabRef.current === targetTab) {
            clearPendingTab(targetTab);
          }
        });
      } else {
        pendingScrollRestoreRef.current = { path: route, y: targetY };
        router.replace(route, { scroll: false });
      }
    },
    [activeTab, memory.byTab, page, router, teamId],
  );

  const slots: Record<Tab, React.ReactNode> = {
    home,
    team,
    notifications,
    user,
  };

  return (
    <>
      {modal}
      <div className="mx-auto w-full max-w-page md:[--page-inset-start:var(--nav-rail-width)]">
        {TAB_ORDER.map((tab) => (
          <div
            key={tab}
            hidden={activeTab !== tab}
            className={cn(
              "min-h-dvh bg-background pt-[calc(env(safe-area-inset-top)+var(--header-height))] pr-[env(safe-area-inset-right)] pb-[calc(env(safe-area-inset-bottom)+5rem)] pl-[env(safe-area-inset-left)]",
              "md:min-h-auto md:pb-[calc(env(safe-area-inset-bottom)+0.5rem)] md:pl-[calc(env(safe-area-inset-left)+var(--page-inset-start))]",
            )}
            style={{
              viewTransitionName: activeTab === tab ? "tab-content" : undefined,
            }}
          >
            <InlineReadErrorVisibility.Provider value={activeTab === tab}>
              <CoveredByWindow.Provider value={isWindowAddress(pathname)}>
                {slots[tab]}
              </CoveredByWindow.Provider>
            </InlineReadErrorVisibility.Provider>
          </div>
        ))}
      </div>
      <NavigationBar activeTab={activeTab} onTabSwitch={switchTab} />
    </>
  );
};
