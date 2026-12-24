import { ErrorPage } from "@/components/custom/error/error-page";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta = {
  title: "Design System/Composites/ErrorPage",
  component: ErrorPage,
  parameters: {
    layout: "fullscreen",
    nextjs: {
      appDirectory: true,
      navigation: { pathname: "/game/507f1f77bcf86cd799439011/sets/1/entry" },
    },
  },
  decorators: [
    (Story) => (
      <main className="flex min-h-dvh flex-col">
        <Story />
      </main>
    ),
  ],
} satisfies Meta<typeof ErrorPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PageNotFound: Story = { args: { state: "pageNotFound" } };

export const DataNotFound: Story = { args: { state: "dataNotFound" } };

export const ParentMissing: Story = {
  args: { state: "dataNotFound", isParentMissing: true },
};

export const Connection: Story = {
  args: { state: "connection", onRetry: () => {} },
};

export const Server: Story = { args: { state: "server", onRetry: () => {} } };

export const SignInFailed: Story = { args: { state: "signInFailed" } };

export const Unexpected: Story = {
  args: { state: "unexpected", onRetry: () => {} },
};
