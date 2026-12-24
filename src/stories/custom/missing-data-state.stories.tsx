import { MissingDataState } from "@/components/custom/error/missing-data-state";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta = {
  title: "Design System/Composites/MissingDataState",
  component: MissingDataState,
} satisfies Meta<typeof MissingDataState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const InDialog: Story = { args: { errors: [] } };
