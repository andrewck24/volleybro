import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogBody,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta = {
  title: "Design System/Molecules/AlertDialog",
  component: AlertDialog,
  parameters: {
    layout: "centered",
    docs: { story: { inline: false, height: "360px" } },
  },
  tags: ["autodocs"],
} satisfies Meta<typeof AlertDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

const Confirmation = ({
  title,
  description,
  footer,
}: {
  title: string;
  description: string;
  footer: React.ReactNode;
}) => (
  <AlertDialog defaultOpen>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
      </AlertDialogHeader>
      <AlertDialogBody>
        <AlertDialogDescription>{description}</AlertDialogDescription>
      </AlertDialogBody>
      <AlertDialogFooter>{footer}</AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

export const TwoShortActions: Story = {
  render: () => (
    <Confirmation
      title="要套用這些變更嗎？"
      description="套用後會立即生效。"
      footer={
        <>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction>套用</AlertDialogAction>
        </>
      }
    />
  ),
};

export const OneDestructiveAction: Story = {
  render: () => (
    <Confirmation
      title="確定要刪除這個項目嗎？"
      description="刪除後無法復原。"
      footer={
        <>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction variant="outline-destructive">
            確認刪除
          </AlertDialogAction>
        </>
      }
    />
  ),
};

export const Pending: Story = {
  render: () => (
    <Confirmation
      title="確定要刪除這個項目嗎？"
      description="動作送出後，按鈕會顯示處理中，直到完成。"
      footer={
        <>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <Button variant="outline-destructive" loading>
            確認刪除
          </Button>
        </>
      }
    />
  ),
};

export const LongTitle: Story = {
  render: () => (
    <Confirmation
      title="確定要把這個項目與它底下的所有內容一起永久刪除嗎？"
      description="標題在可用寬度放不下一行時換行，不截斷。"
      footer={
        <>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction variant="outline-destructive">
            確認刪除
          </AlertDialogAction>
        </>
      }
    />
  ),
};

export const LongActionLabel: Story = {
  render: () => (
    <Confirmation
      title="確定要刪除這個項目嗎？"
      description="標籤在可用寬度放不下一行時，按鈕改為上下排列，預設動作在上。"
      footer={
        <>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction variant="outline-destructive">
            確認刪除項目與所有內容
          </AlertDialogAction>
        </>
      }
    />
  ),
};

export const ThreeActions: Story = {
  render: () => (
    <Confirmation
      title="要儲存這些變更嗎？"
      description="三個以上的按鈕一律上下排列，取消在最下方。"
      footer={
        <>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <Button variant="secondary">不儲存</Button>
          <AlertDialogAction>儲存</AlertDialogAction>
        </>
      }
    />
  ),
};
