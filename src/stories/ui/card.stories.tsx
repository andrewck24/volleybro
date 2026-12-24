import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Item, ItemContent, ItemTitle } from "@/components/ui/item";

const meta = {
  title: "Design System/Molecules/Card",
  component: Card,
  parameters: { layout: "centered" },
  tags: ["autodocs"],
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Card className="w-112.5">
      <CardHeader>
        <CardTitle>Card Title</CardTitle>
        <CardDescription>
          This is the supplementary description text for the card
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p>
          This is the content area of the card, which can contain any content.
        </p>
      </CardContent>
      <CardFooter>
        <p className="text-sm text-muted-foreground">Updated on 2024/03/21</p>
      </CardFooter>
    </Card>
  ),
};

export const InDialog: Story = {
  render: () => (
    <Dialog defaultOpen>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Card in a dialog</DialogTitle>
          <DialogDescription srOnly>A card grouping rows</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Card>
            <CardHeader>
              <CardTitle>Card Title</CardTitle>
            </CardHeader>
            <CardContent>
              <Item>
                <ItemContent>
                  <ItemTitle>Row in the card</ItemTitle>
                </ItemContent>
              </Item>
            </CardContent>
          </Card>
        </DialogBody>
      </DialogContent>
    </Dialog>
  ),
};
