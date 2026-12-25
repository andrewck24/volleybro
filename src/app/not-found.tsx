import type { Metadata } from "next";
import { ERROR_PAGE_MESSAGES } from "@/lib/api/error-messages";
import { documentTitleOf } from "@/lib/page-title";
import { ErrorPage } from "@/components/custom/error/error-page";
import { StatusBarColor } from "@/components/layout/status-bar-color";

export const metadata: Metadata = {
  title: documentTitleOf(ERROR_PAGE_MESSAGES.pageNotFound.title),
};

const NotFound = () => (
  <main className="flex min-h-dvh flex-col">
    <StatusBarColor color="var(--color-background)" />
    <ErrorPage state="pageNotFound" />
  </main>
);

export default NotFound;
