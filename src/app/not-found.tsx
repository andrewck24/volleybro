import type { Metadata } from "next";
import { ErrorPage } from "@/components/custom/error/error-page";
import { StatusBarColor } from "@/components/layout/status-bar-color";

export const metadata: Metadata = { title: "找不到這個頁面 | VolleyBro" };

const NotFound = () => (
  <main className="flex min-h-dvh flex-col">
    <StatusBarColor color="var(--color-background)" />
    <ErrorPage state="pageNotFound" />
  </main>
);

export default NotFound;
