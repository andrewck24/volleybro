import { EntryProgressBar } from "@/components/game/panel/progress-bar";
import type { ProgressStep } from "@/components/game/panel/entry-progress";
import type { Meta, StoryObj } from "@storybook/nextjs";
import { fn } from "storybook/test";

const steps: ProgressStep[] = [
  { key: "player", caption: "選擇球員或對方失誤" },
  { key: "home", caption: "我方得失分紀錄" },
  { key: "away", caption: "對方得失分紀錄" },
];

const meta = {
  title: "Design System/Game/EntryProgressBar",
  component: EntryProgressBar,
  parameters: { layout: "padded" },
  tags: ["autodocs"],
  args: { steps, onStepChange: fn() },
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

export const HomeStep: Story = {
  args: {
    activeStep: 1,
    reachableSteps: [0, 1],
  },
};

export const OpponentErrorCollapsed: Story = {
  args: {
    steps: [
      { key: "player", caption: "選擇球員或對方失誤" },
      { key: "away", caption: "對方得失分紀錄" },
    ],
    activeStep: 1,
    reachableSteps: [0, 1],
  },
};
