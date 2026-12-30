import { getEntryProgress } from "@/components/game/panel/entry-progress";
import { EntryProgressBar } from "@/components/game/panel/progress-bar";
import type {
  GamePlayerView,
  ReduxEntryDraft,
  ReduxStatus,
} from "@/lib/features/game/types";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";

const draft: ReduxEntryDraft = {
  id: "entry-draft",
  seq: 0,
  player: { id: "p1", row: "front" },
  loser: null,
  choice: null,
  cause: null,
};

const PLAYER = { id: "p1", number: 5, name: "王小明" };

const progressArgs = (
  chosen: Partial<ReduxEntryDraft>,
  {
    panel = "home",
    player = PLAYER,
  }: { panel?: ReduxStatus["panel"]; player?: GamePlayerView } = {},
) => {
  const { steps, activeStep, reachableSteps } = getEntryProgress(
    { ...draft, ...chosen },
    { panel, player },
  );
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
  args: progressArgs(
    {
      player: null,
      loser: "away",
      cause: { side: "away", action: "serve-fault" },
    },
    { panel: "away" },
  ),
};

export const LongNameAt320px: Story = {
  args: progressArgs(
    {},
    {
      player: {
        id: "p1",
        number: 14,
        name: "Alexandria Montgomery-Fitzgerald",
      },
    },
  ),
  globals: { viewport: { value: "mobile1", isRotated: false } },
};
