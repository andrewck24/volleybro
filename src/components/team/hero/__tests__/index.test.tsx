import TeamHero from "@/components/team/hero";
import { useTeam } from "@/hooks/use-data";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";

import { createTeam } from "@test/support/fixtures/entities";
import { deferred } from "@test/support/gates";
import { server } from "@test/support/msw/server";
import { answerTeamRequests } from "@test/support/msw/team-handlers";
import { SwrIsolation } from "@test/support/react/swr-isolation";

const ReadAgain = ({ teamId }: { teamId: string }) => {
  const { mutate } = useTeam(teamId);
  return <button onClick={() => void mutate()}>read again</button>;
};

test("the loaded team name is the page heading", async () => {
  const team = createTeam({ name: "Smoke Test" });
  answerTeamRequests({ teams: [team] });

  render(
    <SwrIsolation>
      <TeamHero teamId={team.id} />
    </SwrIsolation>,
  );

  expect(
    await screen.findByRole("heading", { level: 1, name: "Smoke Test" }),
  ).toBeInTheDocument();
});

test("the team name stays while the team is read again", async () => {
  const team = createTeam({ name: "Smoke Test" });
  answerTeamRequests({ teams: [team] });
  render(
    <SwrIsolation>
      <TeamHero teamId={team.id} />
      <ReadAgain teamId={team.id} />
    </SwrIsolation>,
  );
  await screen.findByRole("heading", { name: "Smoke Test" });
  const answer = deferred();
  let isReading = false;
  server.use(
    http.get(`/api/teams/${team.id}`, async () => {
      isReading = true;
      await answer.promise;
      return HttpResponse.json({ ...team, name: "New name" });
    }),
  );

  await userEvent.click(screen.getByRole("button", { name: "read again" }));
  await waitFor(() => expect(isReading).toBe(true));

  expect(
    screen.getByRole("heading", { name: "Smoke Test" }),
  ).toBeInTheDocument();

  answer.release();
  expect(
    await screen.findByRole("heading", { name: "New name" }),
  ).toBeInTheDocument();
});
