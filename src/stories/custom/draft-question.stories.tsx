import { DraftQuestion } from "@/components/custom/draft-question";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";

const meta = {
  title: "Design System/Composites/DraftQuestion",
  component: DraftQuestion,
  parameters: {
    layout: "centered",
    docs: { story: { inline: false, height: "360px" } },
  },
  tags: ["autodocs"],
  args: {
    open: true,
    title: "要捨棄這次修改嗎？",
    description: "這次修改尚未儲存。",
    action: "捨棄修改",
    onCancel: fn(),
    onConfirm: fn(),
  },
} satisfies Meta<typeof DraftQuestion>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
