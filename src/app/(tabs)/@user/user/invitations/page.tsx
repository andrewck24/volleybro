import { Header } from "@/components/layout/header";
import { Invitations } from "@/components/user/invitations";

const InvitationsPage = () => {
  return (
    <>
      <Header title="邀請" backHref="/user" />
      <Invitations className="w-full" />
    </>
  );
};

export default InvitationsPage;
