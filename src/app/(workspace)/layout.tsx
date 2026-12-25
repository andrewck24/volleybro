import { DocumentTitle } from "@/components/layout/document-title";
import { PendingWriteSender } from "@/components/layout/pending-write-sender";
import { StatusBarColor } from "@/components/layout/status-bar-color";

const WorkspaceLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <main className="mx-auto flex w-full max-w-page flex-col pt-[calc(env(safe-area-inset-top)+var(--header-height))] pb-[env(safe-area-inset-bottom)]">
      <DocumentTitle />
      <StatusBarColor color="var(--color-background)" />
      <PendingWriteSender />
      {children}
    </main>
  );
};

export default WorkspaceLayout;
