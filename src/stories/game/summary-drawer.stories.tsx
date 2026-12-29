import {
  SummaryDrawerCard,
  type IndexedEntry,
} from "@/components/game/summary-drawer";
import { EntryType } from "@/entities/game";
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
    recordedBy: "p1",
    recordedAt: new Date(2026, 0, 1, 14, 5).toISOString(),
    home: { action: "serve-point", gamePlayerId: "p1" },
    away: { action: "reception-fault" },
  },
  {
    type: EntryType.RALLY,
    id: "entry-1",
    seq: 1,
    recordedBy: "p1",
    recordedAt: new Date(2026, 0, 1, 14, 6).toISOString(),
    editedBy: "gone",
    editedAt: new Date(2026, 0, 1, 14, 9).toISOString(),
    home: { action: "defense-fault", gamePlayerId: "p2" },
    away: { action: "attack-point" },
  },
];

const entries: IndexedEntry[] = rawEntries.map((entry, originalIndex) => ({
  entry,
  originalIndex,
  score: { home: 1, away: originalIndex },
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
