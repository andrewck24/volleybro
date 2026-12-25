import { Header } from "@/components/layout/header";
import Team from "@/components/team";
import { TeamSwitcher } from "@/components/team/team-switcher";

const TeamPage = async (props: {
  params: Promise<{ teamId: string }>;
  searchParams: Promise<{ tab: string }>;
}) => {
  const params = await props.params;
  const searchParams = await props.searchParams;
  const { teamId } = params;

  return (
    <>
      <Header>
        <TeamSwitcher teamId={teamId} />
      </Header>
      <Team teamId={teamId} tab={searchParams?.tab} />
    </>
  );
};

export default TeamPage;
