import { PreviewCard } from "@/components/game/preview";
import { EntryType, MoveType } from "@/entities/game";
import type { EntryView, GamePlayerView } from "@/lib/features/game/types";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";

const players: GamePlayerView[] = [{ id: "p1", name: "選手一", number: 7 }];

const previousEntry: EntryView = {
  type: EntryType.RALLY,
  id: "entry-previous",
  seq: 0,
  win: true,
  home: {
    score: 12,
    type: MoveType.ATTACK,
    num: 4,
    player: { id: "p1", zone: 4 },
  },
  away: { score: 10, type: MoveType.DEFENSE, num: 7 },
};

const decidedEntry: EntryView = {
  type: EntryType.RALLY,
  id: "entry-decided",
  seq: 1,
  win: true,
  home: {
    score: 13,
    type: MoveType.ATTACK,
    num: 4,
    player: { id: "p1", zone: 4 },
  },
  away: { score: 10, type: MoveType.DEFENSE, num: 7 },
};

const meta = {
  title: "Design System/Game/Preview",
  component: PreviewCard,
  parameters: { layout: "padded" },
  tags: ["autodocs"],
  args: {
    players,
    previousEntry,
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
