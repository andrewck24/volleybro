import { PreviewCard } from "@/components/game/preview";
import { EntryType } from "@/entities/game";
import type { EntryView, GamePlayerView } from "@/lib/features/game/types";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";

const players: GamePlayerView[] = [{ id: "p1", name: "選手一", number: 7 }];

const previousEntry: EntryView = {
  type: EntryType.RALLY,
  id: "entry-previous",
  seq: 0,
  home: { action: "attack-point", gamePlayerId: "p1" },
  away: { action: "defense-fault" },
};

const decidedEntry: EntryView = {
  type: EntryType.RALLY,
  id: "entry-decided",
  seq: 1,
  home: { action: "attack-point", gamePlayerId: "p1" },
  away: { action: "defense-fault" },
};

const meta = {
  title: "Design System/Game/Preview",
  component: PreviewCard,
  parameters: { layout: "padded" },
  tags: ["autodocs"],
  args: {
    players,
    previousEntry,
    previousScore: { home: 12, away: 10 },
    score: { home: 13, away: 10 },
    onSubmit: fn(),
    onExpand: fn(),
  },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PreviewCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Decided: Story = {
  args: {
    entry: decidedEntry,
    isEditing: true,
    isComplete: true,
  },
};
