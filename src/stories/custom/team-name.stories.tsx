import { TeamName } from "@/components/custom/team-name";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta = {
  title: "Design System/Composites/TeamName",
  component: TeamName,
  parameters: { layout: "centered" },
  tags: ["autodocs"],
  decorators: [
    (Story) => (
      <div className="w-32">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TeamName>;

export default meta;
type Story = StoryObj<typeof meta>;

export const LongLatin: Story = {
  args: { children: "Northshore Weekend Volleyball Club" },
};

export const LongCjk: Story = {
  args: { children: "臺北市大安區週末排球交流代表隊" },
};
