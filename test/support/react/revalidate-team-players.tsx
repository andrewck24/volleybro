import { useSWRConfig } from "swr";

export function RevalidateTeamPlayers({ teamId }: { teamId: string }) {
  const { mutate } = useSWRConfig();

  return (
    <button onClick={() => void mutate(`/api/teams/${teamId}/players`)}>
      Refresh roster
    </button>
  );
}
