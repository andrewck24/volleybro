import { ErrorPage } from "@/components/custom/error/error-page";
import { StatusBarColor } from "@/components/layout/status-bar-color";

const NotFound = () => (
  <main className="flex min-h-dvh flex-col">
    <StatusBarColor color="var(--color-background)" />
    <ErrorPage state="pageNotFound" />
  </main>
);

export default NotFound;
