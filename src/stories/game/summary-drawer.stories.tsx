import {
  SummaryDrawerCard,
  type IndexedEntry,
} from "@/components/game/summary-drawer";
import { EntryType, MoveType } from "@/entities/game";
import type { EntryView, GamePlayerView } from "@/lib/features/game/types";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";

const players: GamePlayerView[] = [
  { id: "p1", name: "選手一", number: 4 },
  { id: "p2", name: "選手二", number: 7 },
];

const rawEntries: EntryView[] = [
  {
    type: EntryType.RALLY,
    id: "entry-0",
    seq: 0,
    win: true,
    recordedBy: "p1",
    recordedAt: new Date(2026, 0, 1, 14, 5).toISOString(),
    home: {
      score: 1,
      type: MoveType.SERVING,
      num: 0,
      player: { id: "p1", zone: 1 },
    },
    away: { score: 0, type: MoveType.SERVING, num: 1 },
  },
  {
    type: EntryType.RALLY,
    id: "entry-1",
    seq: 1,
    win: false,
    recordedBy: "p1",
    recordedAt: new Date(2026, 0, 1, 14, 6).toISOString(),
    editedBy: "gone",
    editedAt: new Date(2026, 0, 1, 14, 9).toISOString(),
    home: {
      score: 1,
      type: MoveType.DEFENSE,
      num: 5,
      player: { id: "p2", zone: 4 },
    },
    away: {
      score: 1,
      type: MoveType.ATTACK,
      num: 4,
      player: { id: "p2", zone: 4 },
    },
  },
];

const entries: IndexedEntry[] = rawEntries.map((entry, originalIndex) => ({
  entry,
  originalIndex,
}));

const meta = {
  title: "Design System/Game/SummaryDrawer",
  component: SummaryDrawerCard,
  parameters: { layout: "padded" },
  tags: ["autodocs"],
  args: {
    entries,
    totalEntries: entries.length,
    players,
    recorderNames: new Map([["p1", "選手一"]]),
    onToggle: fn(),
    onEntryClick: fn(),
  },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SummaryDrawerCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {
  args: {
    state: "idle",
  },
};

export const Expanded: Story = {
  args: {
    state: "expanded",
  },
};

export const EmptyIdle: Story = {
  args: {
    entries: [],
    state: "idle",
  },
};
