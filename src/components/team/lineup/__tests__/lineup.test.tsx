import Lineup from "@/components/team/lineup";
import { Position } from "@/entities/team";
import { useTeamPlayers } from "@/hooks/use-data";
import type { LineupView } from "@/lib/features/team/types";
import { makeStore } from "@/lib/redux/store";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createPlayer, createTeam } from "@test/support/fixtures/entities";
import { server } from "@test/support/msw/server";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { http, HttpResponse } from "msw";
import { Provider } from "react-redux";

function RefreshRoster({ teamId }: { teamId: string }) {
  const { mutate } = useTeamPlayers(teamId);
  return <button onClick={() => void mutate()}>重新載入名單</button>;
}

it("saves a rotated lineup without removed players after a roster refresh", async () => {
  const removed = "removed";
  const starter = { id: "starter", position: Position.OP };
  const libero = { id: "libero", position: Position.L };
  const bench = { id: "bench" };
  const sub = { id: removed, entryIndex: {} };
  const emptySlot = { id: null, position: Position.NONE };
  const storedLineup: LineupView = {
    options: { liberoReplaceMode: 2, liberoReplacePosition: Position.OP },
    starting: [
      { id: removed, position: Position.OH },
      { ...starter, sub },
      emptySlot,
      emptySlot,
      emptySlot,
      emptySlot,
    ],
    liberos: [
      { id: removed, position: Position.L },
      { ...libero, sub },
    ],
    substitutes: [{ id: removed }, { ...bench, sub }],
  };
  const team = createTeam({ lineups: [storedLineup] });
  let players = [starter, libero, bench].map(({ id }) =>
    createPlayer({ id, name: id }),
  );
  const save = jest.fn();
  const teamPath = `/api/teams/${team.id}`;
  server.use(
    http.get(teamPath, () => HttpResponse.json(team)),
    http.get(`${teamPath}/players`, () => HttpResponse.json(players)),
    http.patch(`${teamPath}/lineups`, async ({ request }) => {
      const lineups = await request.json();
      save(lineups);
      return HttpResponse.json(lineups);
    }),
  );
  const user = userEvent.setup();
  render(
    <Provider store={makeStore()}>
      <SwrIsolation>
        <Lineup teamId={team.id} />
        <RefreshRoster teamId={team.id} />
      </SwrIsolation>
    </Provider>,
  );

  const saveButton = await screen.findByRole("button", { name: "儲存陣容" });
  expect(saveButton).toBeDisabled();
  expect(save).not.toHaveBeenCalled();
  await user.click(screen.getByText("輪轉"));
  players = players.map((player) =>
    player.id === bench.id ? { ...player, name: "Updated Substitute" } : player,
  );
  await user.click(screen.getByRole("button", { name: "重新載入名單" }));
  expect(await screen.findByText("Updated Substitute")).toBeVisible();
  expect(saveButton).toBeEnabled();
  await user.click(saveButton);

  const clearedSub = { id: null, entryIndex: {} };
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith([
      {
        options: { liberoReplaceMode: 1, liberoReplacePosition: Position.OP },
        starting: [
          { ...starter, sub: clearedSub },
          emptySlot,
          emptySlot,
          emptySlot,
          emptySlot,
          { id: null, position: Position.OH },
        ],
        liberos: [{ ...libero, sub: clearedSub }],
        substitutes: [{ ...bench, sub: clearedSub }],
      },
    ]),
  );
});
