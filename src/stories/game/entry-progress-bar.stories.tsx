import { getEntryProgress } from "@/components/game/panel/entry-progress";
import { EntryProgressBar } from "@/components/game/panel/progress-bar";
import { MoveType } from "@/entities/game";
import type { ReduxEntryDraft } from "@/lib/features/game/types";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";

const draft = (home: Partial<ReduxEntryDraft["home"]>): ReduxEntryDraft => ({
  id: "entry-draft",
  seq: 0,
  win: null,
  home: {
    score: 0,
    type: null,
    num: null,
    player: { id: "p1", zone: 4 },
    ...home,
  },
  away: { score: 0, type: null, num: null },
});

const progressArgs = (home: Partial<ReduxEntryDraft["home"]>) => {
  const { steps, activeStep, reachableSteps } = getEntryProgress(draft(home));
  return { steps, activeStep, reachableSteps };
};

const meta = {
  title: "Design System/Game/EntryProgressBar",
  component: EntryProgressBar,
  parameters: { layout: "padded" },
  tags: ["autodocs"],
  args: { ...progressArgs({}), onStepChange: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EntryProgressBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const HomeStep: Story = {};

export const OpponentErrorCollapsed: Story = {
  args: progressArgs({ type: MoveType.UNFORCED, num: 0 }),
};
