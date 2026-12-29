import { getEntryProgress } from "@/components/game/panel/entry-progress";
import { EntryProgressBar } from "@/components/game/panel/progress-bar";
import type { ReduxEntryDraft } from "@/lib/features/game/types";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";

const draft: ReduxEntryDraft = {
  id: "entry-draft",
  seq: 0,
  player: { id: "p1", row: "front" },
  choice: null,
  cause: null,
};

const progressArgs = (chosen: Partial<ReduxEntryDraft>) => {
  const { steps, activeStep, reachableSteps } = getEntryProgress({
    ...draft,
    ...chosen,
  });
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
  args: progressArgs({
    player: null,
    choice: { side: "away", action: "serve-fault" },
    cause: { side: "away", action: "serve-fault" },
  }),
};
