import { StatusBarColor } from "@/components/layout/status-bar-color";

const EntryLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-start overflow-hidden bg-background">
      <StatusBarColor color="var(--color-card)" />
      {children}
    </div>
  );
};

export default EntryLayout;
