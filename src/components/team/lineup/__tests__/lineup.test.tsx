import { Toaster } from "@/components/ui/toaster";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";
import Lineup from "@/components/team/lineup";
import { Position } from "@/entities/team";
import { useTeam, useTeamPlayers } from "@/hooks/use-data";
import { lineupActions } from "@/lib/features/team/lineup-slice";
import type { LineupView } from "@/lib/features/team/types";
import { makeStore } from "@/lib/redux/store";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createPlayer, createTeam } from "@test/support/fixtures/entities";
import { deferred } from "@test/support/gates";
import { server } from "@test/support/msw/server";
import { answerTeamRequests } from "@test/support/msw/team-handlers";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { http, HttpResponse } from "msw";
import { Provider } from "react-redux";

const empty = { id: null, position: Position.NONE };

function RefreshRoster({ teamId }: { teamId: string }) {
  const { mutate } = useTeamPlayers(teamId);
  return <button onClick={() => void mutate()}>重新載入名單</button>;
}

function RefreshTeam({ teamId }: { teamId: string }) {
  const { team, mutate } = useTeam(teamId);
  return <button onClick={() => void mutate()}>重新載入{team?.name}</button>;
}

it("loads refreshed lineups only while there are no unsaved edits", async () => {
  const lineupWithSubstitutes = (...ids: string[]): LineupView => ({
    options: { liberoReplaceMode: 0, liberoReplacePosition: Position.NONE },
    starting: [empty, empty, empty, empty, empty, empty],
    liberos: [],
    substitutes: ids.map((id) => ({ id })),
  });
  const players = ["Ann", "Bob"].map((id) => createPlayer({ id }));
  let team = createTeam({
    name: "一隊",
    lineups: [lineupWithSubstitutes()],
  });
  const teamPath = `/api/teams/${team.id}`;
  server.use(
    http.get(teamPath, () => HttpResponse.json(team)),
    http.get(`${teamPath}/players`, () => HttpResponse.json(players)),
  );
  const user = userEvent.setup();
  render(
    <Provider store={makeStore()}>
      <SwrIsolation>
        <Lineup teamId={team.id} />
        <RefreshTeam teamId={team.id} />
      </SwrIsolation>
    </Provider>,
  );
  expect(await screen.findByText("替補名單 (0/6)")).toBeVisible();

  team = { ...team, name: "二隊", lineups: [lineupWithSubstitutes("Ann")] };
  await user.click(screen.getByRole("button", { name: "重新載入一隊" }));
  expect(await screen.findByText("替補名單 (1/6)")).toBeVisible();

  await user.click(screen.getByText("輪轉"));
  team = {
    ...team,
    name: "三隊",
    lineups: [lineupWithSubstitutes("Ann", "Bob")],
  };
  await user.click(screen.getByRole("button", { name: "重新載入二隊" }));
  await screen.findByRole("button", { name: "重新載入三隊" });

  expect(screen.getByText("替補名單 (1/6)")).toBeVisible();
  expect(screen.getByRole("button", { name: "儲存陣容" })).toBeEnabled();
});

it("saves a rotated lineup without removed players after a roster refresh", async () => {
  const removed = "removed";
  const starter = { id: "starter", position: Position.OP };
  const libero = { id: "libero", position: Position.L };
  const bench = { id: "bench" };
  const sub = { id: removed, entryIndex: {} };
  const storedLineup: LineupView = {
    options: { liberoReplaceMode: 2, liberoReplacePosition: Position.OP },
    starting: [
      { id: removed, position: Position.OH },
      { ...starter, sub },
      empty,
      empty,
      empty,
      empty,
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
  const save = vi.fn();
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
          empty,
          empty,
          empty,
          empty,
          { id: null, position: Position.OH },
        ],
        liberos: [{ ...libero, sub: clearedSub }],
        substitutes: [{ ...bench, sub: clearedSub }],
      },
    ]),
  );
});

it.each([
  {
    during: "another rotation",
    taps: ["輪轉"],
    message: "已儲存送出的陣容，之後的修改尚未儲存。",
    unsaved: true,
  },
  {
    during: "no edit",
    taps: [],
    message: "已成功儲存陣容設定。",
    unsaved: false,
  },
])(
  "sends one save at a time and settles it after $during",
  async ({ taps, message, unsaved }) => {
    const starters = ["a", "b", "c", "d", "e", "f"].map((id) => ({
      id,
      position: Position.OH,
    }));
    const lineup: LineupView = {
      options: { liberoReplaceMode: 0, liberoReplacePosition: Position.NONE },
      starting: starters,
      liberos: [],
      substitutes: [],
    };
    const rotated = (turns: number) => [
      {
        ...lineup,
        starting: [...starters.slice(turns), ...starters.slice(0, turns)],
      },
    ];
    const team = createTeam({ lineups: [lineup] });
    const responseGate = deferred();
    const requests: unknown[] = [];
    answerTeamRequests({ teams: [team] });
    server.use(
      http.get(`/api/teams/${team.id}/players`, () =>
        HttpResponse.json(starters.map(({ id }) => createPlayer({ id }))),
      ),
      http.patch(`/api/teams/${team.id}/lineups`, async ({ request }) => {
        const body = await request.json();
        requests.push(body);
        await responseGate.promise;
        return HttpResponse.json(body);
      }),
    );
    const user = userEvent.setup();
    render(
      <Provider store={makeStore()}>
        <SwrIsolation>
          <Lineup teamId={team.id} />
          <Toaster />
        </SwrIsolation>
      </Provider>,
    );
    const save = await screen.findByRole("button", { name: "儲存陣容" });
    await user.click(screen.getByText("輪轉"));
    await user.click(save);
    await user.click(save);
    for (const tap of taps) await user.click(screen.getByText(tap));

    await act(async () => responseGate.release());

    expect(await screen.findByText("儲存成功")).toBeVisible();
    expect(screen.getByText(message)).toBeVisible();
    if (!unsaved) {
      expect(save).toBeDisabled();
      expect(requests).toEqual([rotated(1)]);
      return;
    }
    expect(save).toBeEnabled();
    await user.click(save);
    await waitFor(() => expect(save).toBeDisabled());
    expect(requests).toEqual([rotated(1), rotated(2)]);
  },
);

describe("recovering a refused team lineup save", () => {
  it.each(["refresh", "failed refresh", "cancel", "switch team"] as const)(
    "preserves the rotated draft on %s",
    async (action) => {
      const starter = { id: "starter", position: Position.OP };
      const removed = { id: "removed", position: Position.OH };
      const lineup: LineupView = {
        options: { liberoReplaceMode: 0, liberoReplacePosition: Position.NONE },
        starting: [removed, starter, empty, empty, empty, empty],
        liberos: [],
        substitutes: [],
      };
      const secondLineup = {
        ...lineup,
        starting: [starter, removed, empty, empty, empty, empty],
      };
      const team = createTeam({ lineups: [lineup, secondLineup] });
      const teamPath = `/api/teams/${team.id}`;
      const starterView = createPlayer({ id: starter.id, number: 11 });
      const removedView = createPlayer({ id: removed.id, number: 99 });
      const requests: unknown[] = [];
      const responseGate = deferred();
      const newTeam = createTeam({ id: "team-2", lineups: [lineup] });
      let rosterReads = 0;
      let rosterChanged = false;
      server.use(
        http.get(teamPath, () => HttpResponse.json(team)),
        http.get(`${teamPath}/players`, async () => {
          rosterReads++;
          if (!rosterChanged)
            return HttpResponse.json([starterView, removedView]);
          if (action === "failed refresh")
            return HttpResponse.json(
              { code: "UNEXPECTED", reason: "UNHANDLED_ERROR" },
              { status: 500 },
            );
          if (action === "switch team") await responseGate.promise;
          return HttpResponse.json([starterView]);
        }),
        http.patch(`${teamPath}/lineups`, async ({ request }) => {
          const body = await request.json();
          requests.push(body);
          if (JSON.stringify(body).includes(removed.id))
            return HttpResponse.json(
              { code: "VALIDATION", reason: "STALE_LINEUP" },
              { status: 400 },
            );
          return HttpResponse.json(body);
        }),
      );
      const user = userEvent.setup();
      const store = makeStore();
      const editor = (teamId: string) => (
        <Provider store={store}>
          <SwrIsolation>
            <Lineup teamId={teamId} />
            <Toaster />
          </SwrIsolation>
        </Provider>
      );
      const { rerender } = render(editor(team.id));
      const save = await screen.findByRole("button", { name: "儲存陣容" });
      await user.click(screen.getByText("輪轉"));
      rosterChanged = true;
      await user.click(save);

      const dialog = await screen.findByRole("alertdialog", {
        name: "球員名單已變動",
      });
      expect(
        within(dialog).getByText(
          "陣容尚未儲存。更新名單後，已離隊球員的位置會空出來，其他修改會保留。",
        ),
      ).toBeVisible();
      expect(
        screen.queryByText(ERROR_MESSAGES.STALE_LINEUP.title),
      ).not.toBeInTheDocument();
      const rotated = {
        ...lineup,
        starting: [starter, empty, empty, empty, empty, removed],
      };
      expect(requests).toEqual([[rotated, secondLineup]]);

      if (action !== "cancel")
        await user.click(
          within(dialog).getByRole("button", { name: "更新名單" }),
        );

      if (action === "refresh") {
        await waitFor(() => expect(dialog).not.toBeInTheDocument());
        expect(requests).toHaveLength(1);
        expect(rosterReads).toBe(2);
        await user.click(save);
        expect(await screen.findByText("儲存成功")).toBeVisible();
        const cleared = { ...removed, id: null };
        expect(requests[1]).toEqual([
          {
            ...rotated,
            starting: [starter, empty, empty, empty, empty, cleared],
          },
          {
            ...secondLineup,
            starting: [starter, cleared, empty, empty, empty, empty],
          },
        ]);
      } else if (action === "switch team") {
        expect(
          within(dialog).getByRole("button", { name: "更新名單" }),
        ).toBeDisabled();
        server.use(
          http.get("/api/teams/team-2", () => HttpResponse.json(newTeam)),
          http.get("/api/teams/team-2/players", () =>
            HttpResponse.json([starterView, removedView]),
          ),
          http.patch("/api/teams/team-2/lineups", async ({ request }) => {
            const body = await request.json();
            requests.push(body);
            return HttpResponse.json(body);
          }),
        );
        rerender(editor(newTeam.id));
        const secondSave = await screen.findByRole("button", {
          name: "儲存陣容",
        });
        expect(dialog).not.toBeInTheDocument();
        await user.click(screen.getByText("輪轉"));
        await act(async () => responseGate.release());
        await user.click(secondSave);
        expect(await screen.findByText("儲存成功")).toBeVisible();
        expect(requests[1]).toEqual([rotated]);
      } else {
        if (action === "failed refresh") {
          expect(
            await within(dialog).findByText(ERROR_MESSAGES.SERVER_ERROR.title),
          ).toBeVisible();
          expect(dialog).toBeVisible();
          expect(rosterReads).toBe(2);
        } else {
          expect(rosterReads).toBe(1);
        }
        await user.click(within(dialog).getByRole("button", { name: "取消" }));
        await waitFor(() => expect(dialog).not.toBeInTheDocument());
        await user.click(save);
        expect(
          await screen.findByRole("alertdialog", { name: "球員名單已變動" }),
        ).toBeVisible();
        expect(requests).toEqual([
          [rotated, secondLineup],
          [rotated, secondLineup],
        ]);
      }
    },
  );
});

it("shows the stored libero replacement choice each time the dialog opens", async () => {
  const team = createTeam({
    lineups: [
      {
        options: {
          liberoReplaceMode: 0,
          liberoReplacePosition: Position.OH,
        },
        starting: [empty, empty, empty, empty, empty, empty],
        liberos: [],
        substitutes: [],
      },
    ],
  });
  answerTeamRequests({ teams: [team] });
  const user = userEvent.setup();
  render(
    <Provider store={makeStore()}>
      <SwrIsolation>
        <Lineup teamId={team.id} />
      </SwrIsolation>
    </Provider>,
  );
  const trigger = await screen.findByRole("button", { name: /替換模式/ });
  await user.click(trigger);
  let dialog = await screen.findByRole("dialog", { name: "自由球員替換模式" });
  const [mode, position] = within(dialog).getAllByRole("combobox");
  await user.click(mode!);
  await user.click(await screen.findByRole("option", { name: "自動替換" }));
  await user.click(position!);
  await user.click(await screen.findByRole("option", { name: "MB" }));
  expect(mode).toHaveTextContent("自動替換");
  expect(position).toHaveTextContent("MB");
  await user.keyboard("{Escape}");
  await waitFor(() => expect(dialog).not.toBeInTheDocument());

  await user.click(trigger);
  dialog = await screen.findByRole("dialog", { name: "自由球員替換模式" });
  const [storedMode, storedPosition] = within(dialog).getAllByRole("combobox");
  expect(storedMode).toHaveTextContent("手動替換");
  expect(storedPosition).toHaveTextContent("OH");
});

it("applies the manual libero mode when it is confirmed", async () => {
  const team = createTeam({
    lineups: [
      {
        options: {
          liberoReplaceMode: 1,
          liberoReplacePosition: Position.MB,
        },
        starting: [empty, empty, empty, empty, empty, empty],
        liberos: [],
        substitutes: [],
      },
    ],
  });
  answerTeamRequests({ teams: [team] });
  const user = userEvent.setup();
  render(
    <Provider store={makeStore()}>
      <SwrIsolation>
        <Lineup teamId={team.id} />
      </SwrIsolation>
    </Provider>,
  );
  const trigger = await screen.findByRole("button", { name: /替換模式/ });
  await user.click(trigger);
  const dialog = await screen.findByRole("dialog", {
    name: "自由球員替換模式",
  });
  await user.click(within(dialog).getAllByRole("combobox")[0]!);
  await user.click(await screen.findByRole("option", { name: "手動替換" }));
  await user.click(within(dialog).getByRole("button", { name: "確定" }));

  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(trigger).toHaveTextContent("手動替換");
});

describe("when a read has failed but the data is cached", () => {
  const lineupWith = (...ids: string[]): LineupView => ({
    options: { liberoReplaceMode: 0, liberoReplacePosition: Position.NONE },
    starting: [empty, empty, empty, empty, empty, empty],
    liberos: [],
    substitutes: ids.map((id) => ({ id })),
  });
  const players = ["Ann", "Bob"].map((id) => createPlayer({ id }));
  const team = createTeam({ name: "一隊", lineups: [lineupWith("Ann")] });
  const teamPath = `/api/teams/${team.id}`;
  const crash = () =>
    HttpResponse.json(
      { code: "UNEXPECTED", reason: "UNHANDLED_ERROR" },
      { status: 500 },
    );

  const RefreshStatus = () => {
    const { error } = useTeam(team.id);
    return error ? <p>更新失敗</p> : null;
  };

  it("keeps unsaved edits and can still save them", async () => {
    const save = vi.fn();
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
          <RefreshTeam teamId={team.id} />
          <RefreshStatus />
        </SwrIsolation>
      </Provider>,
    );
    await user.click(await screen.findByText("輪轉"));

    server.use(http.get(teamPath, crash));
    await user.click(screen.getByRole("button", { name: "重新載入一隊" }));
    await screen.findByText("更新失敗");

    await user.click(screen.getByRole("button", { name: "儲存陣容" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith([
        expect.objectContaining({ substitutes: [{ id: "Ann" }] }),
      ]),
    );
  });

  it("shows this team's lineup, not the one another page left in the store", async () => {
    server.use(
      http.get(teamPath, () => HttpResponse.json(team)),
      http.get(`${teamPath}/players`, () => HttpResponse.json(players)),
    );
    const store = makeStore();
    const user = userEvent.setup();
    const page = (content: React.ReactNode) => (
      <Provider store={store}>
        <SwrIsolation cache={cache}>
          {content}
          <RefreshTeam teamId={team.id} />
          <RefreshRoster teamId={team.id} />
          <RefreshStatus />
        </SwrIsolation>
      </Provider>
    );
    const cache = new Map();
    const { rerender } = render(page(null));
    await screen.findByRole("button", { name: "重新載入一隊" });
    server.use(http.get(teamPath, crash));
    await user.click(screen.getByRole("button", { name: "重新載入一隊" }));
    await screen.findByText("更新失敗");
    store.dispatch(
      lineupActions.initialize([lineupWith("other-1", "other-2")]),
    );

    rerender(page(<Lineup teamId={team.id} />));

    expect(await screen.findByText("替補名單 (1/6)")).toBeVisible();
  });
});

it.each([
  { list: "starting", position: Position.OH },
  { list: "liberos", position: Position.L },
] as const)(
  "selects and replaces the first $list player",
  async ({ list, position }) => {
    const lineup: LineupView = {
      options: { liberoReplaceMode: 0, liberoReplacePosition: Position.NONE },
      starting:
        list === "starting"
          ? [{ id: "first", position }, empty, empty, empty, empty, empty]
          : [empty, empty, empty, empty, empty, empty],
      liberos: list === "liberos" ? [{ id: "first", position }] : [],
      substitutes: [{ id: "bench" }, { id: "replacement" }],
    };
    const team = createTeam({ lineups: [lineup] });
    const players = [
      createPlayer({ id: "first", name: "First", number: 11 }),
      createPlayer({ id: "replacement", name: "Replacement", number: 22 }),
      createPlayer({ id: "bench", name: "Bench", number: 33 }),
      createPlayer({ id: "other", name: "Other", number: 44 }),
    ];
    answerTeamRequests({ teams: [team] });
    server.use(
      http.get(`/api/teams/${team.id}/players`, () =>
        HttpResponse.json(players),
      ),
    );
    const user = userEvent.setup();
    render(
      <Provider store={makeStore()}>
        <SwrIsolation>
          <Lineup teamId={team.id} />
        </SwrIsolation>
      </Provider>,
    );
    await user.click(await screen.findByText("11"));
    expect(screen.getByText("First")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "編輯位置" }));
    expect(
      screen.getByRole("button", {
        name: new RegExp(position === Position.L ? "自由" : "主攻"),
      }),
    ).toHaveAttribute("aria-pressed", "true");
    if (list === "starting") {
      await user.click(screen.getByRole("button", { name: /舉球/ }));
      expect(screen.getAllByText("S")).toHaveLength(2);
    } else {
      await user.click(screen.getByRole("button", { name: /自由/ }));
    }
    await user.click(screen.getByRole("button", { name: "更換球員" }));
    await user.click(screen.getByText("Replacement"));
    expect(screen.getByText("Replacement")).toBeVisible();
    expect(screen.getAllByText("22")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "更換球員" }));
    expect(screen.getByText("Bench")).toBeVisible();
    expect(screen.queryByText("Replacement")).not.toBeInTheDocument();
    await user.click(screen.getByText("Other"));
    expect(screen.getByText("Other")).toBeVisible();
    expect(screen.getAllByText("44")).toHaveLength(2);
  },
);

it("fills the first empty libero slot", async () => {
  const lineup: LineupView = {
    options: { liberoReplaceMode: 0, liberoReplacePosition: Position.NONE },
    starting: [empty, empty, empty, empty, empty, empty],
    liberos: [],
    substitutes: [{ id: "replacement" }],
  };
  const team = createTeam({ lineups: [lineup] });
  let saved: unknown;
  answerTeamRequests({ teams: [team] });
  server.use(
    http.patch(`/api/teams/${team.id}/lineups`, async ({ request }) => {
      const lineups = (await request.json()) as LineupView[];
      saved = lineups;
      return HttpResponse.json(lineups);
    }),
    http.get(`/api/teams/${team.id}/players`, () =>
      HttpResponse.json([
        createPlayer({ id: "replacement", name: "Replacement", number: 22 }),
      ]),
    ),
  );
  const user = userEvent.setup();
  render(
    <Provider store={makeStore()}>
      <SwrIsolation>
        <Lineup teamId={team.id} />
      </SwrIsolation>
    </Provider>,
  );
  await screen.findByText("Replacement");
  await user.click(
    screen.getAllByText((_text, card) => card?.textContent === "", {
      selector: "[data-player-card]",
    })[0]!,
  );
  await user.click(screen.getByText("Replacement"));
  expect(screen.getAllByText("22")).toHaveLength(2);
  await user.click(screen.getByRole("button", { name: "返回設定" }));
  await user.click(screen.getByRole("button", { name: "儲存陣容" }));
  await waitFor(() =>
    expect(saved).toEqual([
      expect.objectContaining({
        liberos: [expect.objectContaining({ id: "replacement" })],
      }),
    ]),
  );
});

it("blocks adding to a full bench only while no starter is being replaced", async () => {
  const bench = ["b1", "b2", "b3", "b4", "b5", "b6"];
  const lineup: LineupView = {
    options: { liberoReplaceMode: 0, liberoReplacePosition: Position.NONE },
    starting: [empty, empty, empty, empty, empty, empty],
    liberos: [{ id: "libero", position: Position.L }],
    substitutes: bench.map((id) => ({ id })),
  };
  const team = createTeam({ lineups: [lineup] });
  answerTeamRequests({ teams: [team] });
  server.use(
    http.get(`/api/teams/${team.id}/players`, () =>
      HttpResponse.json([
        ...bench.map((id) => createPlayer({ id, name: id })),
        createPlayer({ id: "libero", name: "Libero" }),
        createPlayer({ id: "spare", name: "Spare", number: 22 }),
        createPlayer({ id: "other", name: "Other", number: 44 }),
      ]),
    ),
  );
  const user = userEvent.setup();
  render(
    <Provider store={makeStore()}>
      <SwrIsolation>
        <Lineup teamId={team.id} />
      </SwrIsolation>
    </Provider>,
  );
  await screen.findByText("Spare");
  await user.click(screen.getAllByRole("button", { name: "調整" })[0]!);
  const spare = () => screen.getByRole("button", { name: /Spare/ });
  expect(spare()).toBeDisabled();
  expect(spare()).toHaveAccessibleDescription("已達替補人數上限");
  expect(screen.getByText("已達替補人數上限")).toBeVisible();

  const startingSlot = () =>
    screen.getAllByText((_text, card) => card?.textContent === "", {
      selector: "[data-player-card]",
    })[1]!;
  await user.click(startingSlot());
  expect(spare()).toBeEnabled();
  expect(screen.queryByText("已達替補人數上限")).not.toBeInTheDocument();

  await user.click(spare());
  expect(screen.getAllByText("22")).toHaveLength(2);
  await user.click(screen.getByRole("button", { name: "返回設定" }));
  expect(screen.getByText("替補名單 (6/5)")).toBeVisible();
  await user.click(screen.getAllByRole("button", { name: "調整" })[0]!);
  const other = () => screen.getByRole("button", { name: /Other/ });
  expect(other()).toBeDisabled();

  await user.click(screen.getByRole("button", { name: /b1/ }));
  expect(other()).toBeDisabled();
  await user.click(screen.getByRole("button", { name: /b2/ }));
  expect(other()).toBeEnabled();
  expect(screen.queryByText("已達替補人數上限")).not.toBeInTheDocument();
  await user.click(other());
  expect(screen.getByText("替補名單 (5/5)")).toBeVisible();
});
