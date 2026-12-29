import { GameHeader } from "@/components/game/header";
import { EntryType, MoveType } from "@/entities/game";
import {
  PendingWritesContext,
  type PendingWritesApi,
} from "@/hooks/use-pending-writes";
import {
  PENDING_WRITE_UNSENT_ATTEMPTS,
  writeKey,
} from "@/lib/features/game/pending-writes";
import { pendingWritesActions } from "@/lib/features/game/pending-writes-slice";
import { gameActions } from "@/lib/features/game/game-slice";
import type { GameView } from "@/lib/features/game/types";
import { makeStore } from "@/lib/redux/store";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Provider } from "react-redux";
import { SWRConfig } from "swr";
import { fn } from "storybook/test";

const stubQueue: PendingWritesApi = {
  enqueue: fn(),
  flush: fn(async () => ({ ok: true as const })),
  retry: fn(async () => ({ ok: true as const })),
  discard: fn(),
};

const gameId = "game-1";

const lineup = {
  options: { liberoReplaceMode: 0 as const, liberoReplacePosition: "" },
  starting: [],
  liberos: [],
  substitutes: [],
};

const game: GameView = {
  id: gameId,
  result: null,
  teamId: "team-1",
  info: {
    format: { maxSets: 5, targetScore: 25, decidingSetTargetScore: 15 },
  },
  teams: {
    home: { id: "team-1", name: "我方", players: [], staffs: [] },
    away: { id: "team-2", name: "對手", players: [], staffs: [] },
  },
  sets: [
    {
      result: { winner: "home", endedBy: "score" },
      startingLineups: { home: lineup },
      lineups: { home: lineup },
      options: { serve: "home" },
      entries: [],
    },
    {
      result: { winner: "away", endedBy: "score" },
      startingLineups: { home: lineup },
      lineups: { home: lineup },
      options: { serve: "home" },
      entries: [],
    },
    {
      result: null,
      startingLineups: { home: lineup },
      lineups: { home: lineup },
      options: { serve: "home" },
      entries: [
        {
          type: EntryType.RALLY,
          id: "e1",
          seq: 0,
          win: true,
          recordedBy: "p1",
          recordedAt: "2026-01-01T10:00:00.000Z",
          home: { score: 6, type: MoveType.ATTACK, num: 4 },
          away: { score: 3, type: MoveType.DEFENSE, num: 7 },
        },
      ],
    },
  ],
} as unknown as GameView;

const store = makeStore();
store.dispatch(gameActions.initialize({ game, setIndex: 2 }));

const meta = {
  title: "Design System/Game/Header",
  component: GameHeader,
  parameters: { layout: "fullscreen", nextjs: { appDirectory: true } },
  tags: ["autodocs"],
  args: {
    gameId,
    onStatsOpen: fn(),
    onSettingsOpen: fn(),
  },
  decorators: [
    (Story) => (
      <SWRConfig
        value={{
          provider: () => new Map([[`/api/games/${gameId}`, { data: game }]]),
        }}
      >
        <Provider store={store}>
          <PendingWritesContext.Provider value={stubQueue}>
            <Story />
          </PendingWritesContext.Provider>
        </Provider>
      </SWRConfig>
    ),
  ],
} satisfies Meta<typeof GameHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Width375: Story = {
  globals: { viewport: { value: "375-667", isRotated: false } },
};

export const Width320: Story = {
  globals: { viewport: { value: "mobile320", isRotated: false } },
};

export const WithTip: Story = {
  args: { tip: { isOpen: true, dismiss: fn(), end: fn() } },
};

const pendingRally = {
  type: EntryType.RALLY,
  id: "pending-1",
  seq: 1,
  at: "2026-10-27T01:02:03.000Z",
  win: true,
  home: { score: 7, type: MoveType.ATTACK, num: 4 },
  away: { score: 3, type: MoveType.DEFENSE, num: 7 },
} as const;

const queueRally = () =>
  store.dispatch(
    pendingWritesActions.enqueued({
      entry: pendingRally,
      gameId,
      setIndex: 2,
    }),
  );

const transient = {
  code: "TRANSIENT",
  reason: "NETWORK_ERROR",
  status: 503,
} as const;

export const Unsent: Story = {
  decorators: [
    (Story) => {
      queueRally();
      for (let i = 0; i < PENDING_WRITE_UNSENT_ATTEMPTS; i++) {
        store.dispatch(
          pendingWritesActions.flushFailed({
            keys: [writeKey(pendingRally)],
            retryable: true,
            lastError: transient,
          }),
        );
      }
      return <Story />;
    },
  ],
};

export const Failed: Story = {
  decorators: [
    (Story) => {
      queueRally();
      store.dispatch(
        pendingWritesActions.flushFailed({
          keys: [writeKey(pendingRally)],
          retryable: false,
          lastError: { code: "VALIDATION", reason: "BAD_REQUEST", status: 400 },
        }),
      );
      return <Story />;
    },
  ],
};

export const TeamNamesWithDescenders: Story = {
  globals: Width320.globals,
  decorators: [
    (Story) => (
      <SWRConfig
        value={{
          provider: () =>
            new Map([
              [
                `/api/games/${gameId}`,
                {
                  data: {
                    ...game,
                    teams: {
                      home: { ...game.teams.home, name: "Gryphons" },
                      away: { ...game.teams.away, name: "jpg 隊" },
                    },
                  },
                },
              ],
            ]),
        }}
      >
        <Story />
      </SWRConfig>
    ),
  ],
};

export const StorageUnavailable: Story = {
  decorators: [
    (Story) => {
      store.dispatch(pendingWritesActions.storageUnavailable());
      return <Story />;
    },
  ],
};
