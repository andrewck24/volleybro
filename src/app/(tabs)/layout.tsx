import { DocumentTitle } from "@/components/layout/document-title";
import { PendingWriteSender } from "@/components/layout/pending-write-sender";
import { StatusBarColor } from "@/components/layout/status-bar-color";
import {
  TabContainer,
  type TabContainerProps,
} from "@/components/layout/tab-container";

const ProtectedLayout = (props: TabContainerProps) => {
  return (
    <>
      <DocumentTitle />
      <PendingWriteSender />
      <StatusBarColor color="var(--color-background)" />
      <TabContainer {...props} />
    </>
  );
};

export default ProtectedLayout;
