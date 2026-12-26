"use client";
import { InlineReadErrorVisibility } from "@/components/custom/error/read-error-context";
import { NavigationBar } from "@/components/layout/nav";
import { useActiveTeamId } from "@/hooks/use-data";
import { cn } from "@/lib/utils";
import { usePathname, useRouter } from "next/navigation";
import { Component, useCallback, useEffect, useRef, useState } from "react";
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
};

export type TabSwitchProps = {
  activeTab: Tab;
  onTabSwitch: (tab: Tab) => void;
};

class LeavingPageScroll extends Component<{
  page: string;
  onLeave: (page: string, scrollY: number) => void;
}> {
  getSnapshotBeforeUpdate() {
    return window.scrollY;
  }

  componentDidUpdate(
    previous: Readonly<{ page: string }>,
    _state: unknown,
    scrollY: number,
  ) {
    if (previous.page !== this.props.page)
      this.props.onLeave(previous.page, scrollY);
  }

  render() {
    return null;
  }
}

export const TabContainer = ({
  home,
  notifications,
  user,
  team,
}: TabContainerProps) => {
  const pathname = usePathname();
  const router = useRouter();
  const [pendingTab, setPendingTab] = useState<Tab | null>(null);
  const activeTab = pendingTab ?? resolveTabFromPath(pathname);
  const [memory, setMemory] = useState<{
    page?: string;
    byTab: Partial<Record<Tab, string>>;
  }>({ byTab: {} });
  if (pathname !== memory.page) {
    setMemory({
      page: pathname,
      byTab: { ...memory.byTab, [resolveTabFromPath(pathname)]: pathname },
    });
  }
  const { teamId } = useActiveTeamId();
  const scrollPositions = useRef<Record<string, number>>({});
  const prevPathRef = useRef<string>(pathname);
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
    const tab = resolveTabFromPath(pathname);
    currentPathTabRef.current = tab;

    if (pendingScrollRestoreRef.current?.path === pathname) {
      window.scrollTo({
        top: pendingScrollRestoreRef.current.y,
        behavior: "instant",
      });
      pendingScrollRestoreRef.current = null;
    }

    if (transitionTargetTabRef.current === tab) clearPendingTab(tab);

    if (prev === pathname) return;
    prevPathRef.current = pathname;
    if (resolveTabFromPath(prev) !== tab) return;
    window.scrollTo({
      top: scrollPositions.current[pathname] ?? 0,
      behavior: "instant",
    });
  }, [pathname]);

  const savePageLeftWithinTab = (page: string, scrollY: number) => {
    if (resolveTabFromPath(page) === resolveTabFromPath(pathname))
      scrollPositions.current[page] = scrollY;
  };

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

        if (pathname === root) {
          window.scrollTo({ top: 0, behavior: "smooth" });
        } else {
          router.replace(root, { scroll: false });
          window.scrollTo({ top: 0, behavior: "instant" });
        }
        return;
      }

      const routeOf = (tab: Tab) => {
        const remembered = memory.byTab[tab];
        return remembered && remembered !== getTabRoot(tab)
          ? remembered
          : getTabRoot(tab, teamId);
      };
      const shownPage =
        resolveTabFromPath(pathname) === activeTab
          ? pathname
          : routeOf(activeTab);
      scrollPositions.current[shownPage] = window.scrollY;

      const direction =
        TAB_ORDER.indexOf(newTab) > TAB_ORDER.indexOf(activeTab)
          ? "forward"
          : "backward";
      document.documentElement.dataset.direction = direction;

      const route = routeOf(newTab);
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
    [activeTab, memory.byTab, pathname, router, teamId],
  );

  const slots: Record<Tab, React.ReactNode> = {
    home,
    team,
    notifications,
    user,
  };

  return (
    <>
      <LeavingPageScroll page={pathname} onLeave={savePageLeftWithinTab} />
      <div className="mx-auto w-full max-w-page md:[--page-inset-start:var(--nav-rail-width)]">
        {TAB_ORDER.map((tab) => (
          <div
            key={tab}
            className={cn(
              "min-h-dvh bg-background pt-[calc(env(safe-area-inset-top)+var(--header-height))] pr-[env(safe-area-inset-right)] pb-[calc(env(safe-area-inset-bottom)+5rem)] pl-[env(safe-area-inset-left)]",
              "md:min-h-auto md:pb-[calc(env(safe-area-inset-bottom)+0.5rem)] md:pl-[calc(env(safe-area-inset-left)+var(--page-inset-start))]",
              activeTab === tab ? "block" : "hidden",
            )}
            style={{
              viewTransitionName: activeTab === tab ? "tab-content" : undefined,
            }}
          >
            <InlineReadErrorVisibility.Provider value={activeTab === tab}>
              {slots[tab]}
            </InlineReadErrorVisibility.Provider>
          </div>
        ))}
      </div>
      <NavigationBar activeTab={activeTab} onTabSwitch={switchTab} />
    </>
  );
};
