import { pressAndroidBack } from "@test/support/dom/android-back";

import { SummaryDrawerCard } from "@/components/game/summary-drawer";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const expectClosed = (name: string) =>
  waitFor(() =>
    expect(screen.queryByRole("dialog", { name })).not.toBeInTheDocument(),
  );

describe("Android back gesture", () => {
  it("closes a popover before the drawer under it", async () => {
    const user = userEvent.setup();
    render(
      <Drawer defaultOpen>
        <DrawerContent>
          <DrawerTitle>下層</DrawerTitle>
          <Popover>
            <PopoverTrigger>開啟上層</PopoverTrigger>
            <PopoverContent aria-label="上層">日曆</PopoverContent>
          </Popover>
        </DrawerContent>
      </Drawer>,
    );
    await user.click(await screen.findByRole("button", { name: "開啟上層" }));
    await screen.findByRole("dialog", { name: "上層" });

    act(pressAndroidBack);
    await expectClosed("上層");
    expect(screen.getByRole("dialog", { name: "下層" })).toBeInTheDocument();

    act(pressAndroidBack);
    await expectClosed("下層");
  });

  it("closes a dialog above the rally drawer before collapsing the drawer", async () => {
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
            <DialogTitle>上層</DialogTitle>
          </DialogContent>
        </Dialog>
      </>,
    );
    await screen.findByRole("dialog", { name: "上層" });

    act(pressAndroidBack);
    await expectClosed("上層");
    expect(onToggle).not.toHaveBeenCalled();

    act(pressAndroidBack);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("leaves the page when a dialog is open above the collapsed rally drawer", async () => {
    const back = jest.spyOn(window.history, "back").mockImplementation();
    render(
      <>
        <SummaryDrawerCard
          entries={[]}
          totalEntries={0}
          players={[]}
          state="idle"
        />
        <Dialog defaultOpen>
          <DialogContent>
            <DialogTitle>上層</DialogTitle>
          </DialogContent>
        </Dialog>
      </>,
    );
    await screen.findByRole("dialog", { name: "上層" });

    act(pressAndroidBack);

    expect(back).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog", { name: "上層" })).toBeInTheDocument();
    back.mockRestore();
  });
});
