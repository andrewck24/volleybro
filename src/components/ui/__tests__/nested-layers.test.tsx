import { SummaryDrawerCard } from "@/components/game/summary-drawer";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

const PopoverInDrawer = () => (
  <Drawer defaultOpen>
    <DrawerContent>
      <DrawerTitle>下層</DrawerTitle>
      <Popover>
        <PopoverTrigger>開啟上層</PopoverTrigger>
        <PopoverContent aria-label="上層">日曆</PopoverContent>
      </Popover>
    </DrawerContent>
  </Drawer>
);

const PopoverInDialog = () => (
  <Dialog defaultOpen>
    <DialogContent>
      <DialogTitle>下層</DialogTitle>
      <Popover>
        <PopoverTrigger>開啟上層</PopoverTrigger>
        <PopoverContent aria-label="上層">日曆</PopoverContent>
      </Popover>
    </DialogContent>
  </Dialog>
);

const DialogAboveDrawer = () => {
  const [isEditing, setIsEditing] = useState(false);
  return (
    <>
      <Drawer defaultOpen>
        <DrawerContent>
          <DrawerTitle>下層</DrawerTitle>
          <button type="button" onClick={() => setIsEditing(true)}>
            開啟上層
          </button>
        </DrawerContent>
      </Drawer>
      <Dialog open={isEditing} onOpenChange={setIsEditing}>
        <DialogContent>
          <DialogTitle>上層</DialogTitle>
        </DialogContent>
      </Dialog>
    </>
  );
};

const expectClosed = (role: string, name: string) =>
  waitFor(() =>
    expect(screen.queryByRole(role, { name })).not.toBeInTheDocument(),
  );

const waitForFocusOn = async (role: string, name: string) => {
  const layer = await screen.findByRole(role, { name });
  await waitFor(() => expect(layer).toHaveFocus());
};

describe("nested layers", () => {
  it.each([
    ["a popover in a drawer", PopoverInDrawer],
    ["a dialog above a modal drawer", DialogAboveDrawer],
  ])("closes %s one layer per Escape", async (_, Layers) => {
    const user = userEvent.setup();
    render(<Layers />);
    await user.click(await screen.findByRole("button", { name: "開啟上層" }));
    await waitForFocusOn("dialog", "上層");

    await user.keyboard("{Escape}");
    await expectClosed("dialog", "上層");
    expect(screen.getByRole("dialog", { name: "下層" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await expectClosed("dialog", "下層");
  });

  it.each([
    ["drawer", "mouse", PopoverInDrawer, "drawer-viewport", "[MouseLeft]"],
    ["drawer", "touch", PopoverInDrawer, "drawer-viewport", "[TouchA]"],
    ["dialog", "mouse", PopoverInDialog, "dialog-overlay", "[MouseLeft]"],
    ["dialog", "touch", PopoverInDialog, "dialog-overlay", "[TouchA]"],
  ])(
    "closes a popover before the %s when a %s press lands on the scrim",
    async (_layer, _input, Layers, scrimId, keys) => {
      const user = userEvent.setup();
      render(<Layers />);
      await user.click(await screen.findByRole("button", { name: "開啟上層" }));
      await waitForFocusOn("dialog", "上層");
      const scrim = screen.getByTestId(scrimId);

      await user.pointer({ keys, target: scrim });
      await expectClosed("dialog", "上層");
      expect(screen.getByRole("dialog", { name: "下層" })).toBeInTheDocument();

      await user.pointer({ keys, target: scrim });
      await expectClosed("dialog", "下層");
    },
  );

  it("closes a dialog above the rally drawer before the drawer", async () => {
    const user = userEvent.setup();
    const onToggle = jest.fn();
    render(
      <>
        <SummaryDrawerCard
          entries={[]}
          totalEntries={0}
          players={[]}
          state="expanded"
          onToggle={onToggle}
        />
        <Dialog defaultOpen>
          <DialogContent>
            <DialogTitle>編輯紀錄</DialogTitle>
          </DialogContent>
        </Dialog>
      </>,
    );
    await waitForFocusOn("dialog", "編輯紀錄");

    await user.keyboard("{Escape}");
    await expectClosed("dialog", "編輯紀錄");
    expect(onToggle).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(onToggle).toHaveBeenCalledTimes(1));
  });

  it("closes a select in a dialog before the dialog", async () => {
    const user = userEvent.setup();
    render(
      <Dialog defaultOpen>
        <DialogContent>
          <DialogTitle>替換模式</DialogTitle>
          <Select>
            <SelectTrigger aria-label="位置">
              <SelectValue placeholder="選擇位置" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="S">舉球員</SelectItem>
            </SelectContent>
          </Select>
        </DialogContent>
      </Dialog>,
    );
    const trigger = await screen.findByRole("combobox", { name: "位置" });
    await user.click(trigger);
    await screen.findByRole("option", { name: "舉球員" });
    await waitFor(() => expect(trigger).not.toHaveFocus());

    await user.tab();
    await user.tab({ shift: true });
    expect(screen.getByRole("option", { name: "舉球員" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await expectClosed("option", "舉球員");
    expect(
      screen.getByRole("dialog", { name: "替換模式" }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await expectClosed("dialog", "替換模式");
  });

  it("keeps a confirmation and the dialog under it through Escape, and cancel closes only the confirmation", async () => {
    const user = userEvent.setup();
    render(
      <Dialog defaultOpen>
        <DialogContent>
          <DialogTitle>編輯球員</DialogTitle>
          <AlertDialog>
            <AlertDialogTrigger>離開</AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogTitle>放棄變更？</AlertDialogTitle>
              <AlertDialogCancel>繼續編輯</AlertDialogCancel>
            </AlertDialogContent>
          </AlertDialog>
        </DialogContent>
      </Dialog>,
    );
    await user.click(await screen.findByRole("button", { name: "離開" }));
    const cancel = await screen.findByRole("button", { name: "繼續編輯" });
    await waitFor(() => expect(cancel).toHaveFocus());

    await user.keyboard("{Escape}");
    await user.click(cancel);

    await expectClosed("alertdialog", "放棄變更？");
    expect(
      screen.getByRole("dialog", { name: "編輯球員" }),
    ).toBeInTheDocument();
  });
});
