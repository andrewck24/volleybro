import { UnknownTeamAddress } from "@/components/custom/error/unknown-team-address";
import { ERROR_PAGE_MESSAGES } from "@/lib/api/error-messages";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: ERROR_PAGE_MESSAGES.pageNotFound.title,
};

const UnknownTeamAddressPage = async (props: {
  params: Promise<{ teamId: string; unknown: string[] }>;
}) => {
  const { teamId, unknown } = await props.params;

  return (
    <UnknownTeamAddress address={`/team/${teamId}/${unknown.join("/")}`} />
  );
};

export default UnknownTeamAddressPage;
