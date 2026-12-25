import { DocumentTitle } from "@/components/layout/document-title";
import { PendingWriteSender } from "@/components/layout/pending-write-sender";
const GameLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <main className="flex w-full flex-col items-center justify-center gap-2 pt-[calc(env(safe-area-inset-top)+var(--header-height))] pb-[env(safe-area-inset-bottom)]">
      <DocumentTitle />
      <PendingWriteSender />
      {children}
    </main>
  );
};

export default GameLayout;
