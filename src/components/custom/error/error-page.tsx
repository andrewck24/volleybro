"use client";

import { InlineReadErrorVisibility } from "@/components/custom/error/read-error-context";
import { Button, Link } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { useDocumentTitle } from "@/hooks/use-document-title";
import { useHydrated } from "@/hooks/use-hydrated";
import { useShownReadErrorKind } from "@/hooks/use-inline-read-errors";
import {
  ERROR_PAGE_MESSAGES,
  type ErrorPageState,
} from "@/lib/api/error-messages";
import { parentPageOf, type PageLink } from "@/lib/parent-page";
import { usePathname } from "next/navigation";
import { useContext } from "react";
import type { IconType } from "react-icons";
import {
  RiAlertLine,
  RiCloudOffLine,
  RiFileCloseLine,
  RiLoginBoxLine,
  RiRefreshLine,
  RiSearchLine,
  RiWifiOffLine,
} from "react-icons/ri";

const ICONS: Record<ErrorPageState, IconType> = {
  pageNotFound: RiSearchLine,
  dataNotFound: RiFileCloseLine,
  connection: RiWifiOffLine,
  server: RiCloudOffLine,
  signInFailed: RiLoginBoxLine,
  unexpected: RiAlertLine,
};

const WRAPPING_BUTTON = "h-auto min-h-control-lg w-full px-2 whitespace-normal";

const HOME: PageLink = { href: "/home", label: "回到首頁" };
const SIGN_IN: PageLink = { href: "/auth/sign-in", label: "重新登入" };

const readKindOf = (state: ErrorPageState) =>
  state === "dataNotFound" || state === "connection" || state === "server"
    ? state
    : undefined;

const isShownOnArrival = (state: ErrorPageState) =>
  state === "pageNotFound" || state === "signInFailed";

interface ErrorPageProps {
  state: ErrorPageState;
  onRetry?: () => void;
  isParentMissing?: boolean;
}

export function ErrorPage({
  state,
  onRetry,
  isParentMissing = false,
}: ErrorPageProps) {
  const isVisible = useContext(InlineReadErrorVisibility);
  const isHydrated = useHydrated();
  const pathname = usePathname();
  useShownReadErrorKind(readKindOf(state));
  const { title, description } = ERROR_PAGE_MESSAGES[state];
  useDocumentTitle(
    `${title} | VolleyBro`,
    isVisible && !isShownOnArrival(state),
  );

  const Icon = ICONS[state];
  const parent =
    isHydrated && !isParentMissing ? parentPageOf(pathname) : undefined;
  const waysBack = parent ? [parent, HOME] : [HOME];
  const links =
    state === "signInFailed"
      ? [SIGN_IN]
      : onRetry
        ? waysBack.slice(0, 1)
        : waysBack;

  return (
    <Empty className="justify-[safe_center] min-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-10rem)] w-full overflow-y-auto">
      <EmptyHeader role={isShownOnArrival(state) ? undefined : "alert"}>
        <EmptyMedia variant="icon">
          <Icon />
        </EmptyMedia>
        <EmptyTitle render={<h1 />}>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        {onRetry && (
          <Button size="lg" className={WRAPPING_BUTTON} onClick={onRetry}>
            <RiRefreshLine />
            再試一次
          </Button>
        )}
        {links.map(({ href, label }, index) => (
          <Link
            key={href}
            href={href}
            size="lg"
            variant={onRetry || index > 0 ? "outline" : "default"}
            className={WRAPPING_BUTTON}
          >
            {label}
          </Link>
        ))}
      </EmptyContent>
    </Empty>
  );
}
