import { ErrorPage } from "@/components/custom/error/error-page";
import { StatusBarColor } from "@/components/layout/status-bar-color";
import { ERROR_PAGE_MESSAGES } from "@/lib/api/error-messages";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: ERROR_PAGE_MESSAGES.signInFailed.title,
};

const SignInErrorPage = () => (
  <main className="flex min-h-dvh flex-col">
    <StatusBarColor color="var(--color-background)" />
    <ErrorPage state="signInFailed" />
  </main>
);

export default SignInErrorPage;
