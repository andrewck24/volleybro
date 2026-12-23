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

const expectClosed = (role: string, name: string) =>
  waitFor(() =>
    expect(screen.queryByRole(role, { name })).not.toBeInTheDocument(),
  );

describe("nested layers", () => {
  it("closes a layer above a drawer before the drawer", async () => {
    const user = userEvent.setup();
    render(
      <Drawer defaultOpen>
        <DrawerContent>
          <DrawerTitle>新增賽事</DrawerTitle>
          <Popover>
            <PopoverTrigger>比賽日期</PopoverTrigger>
            <PopoverContent aria-label="日曆">日曆</PopoverContent>
          </Popover>
        </DrawerContent>
      </Drawer>,
    );
    await user.click(await screen.findByRole("button", { name: "比賽日期" }));
    const calendar = await screen.findByRole("dialog", { name: "日曆" });
    await waitFor(() => expect(calendar).toHaveFocus());

    await user.keyboard("{Escape}");
    await expectClosed("dialog", "日曆");
    expect(
      screen.getByRole("dialog", { name: "新增賽事" }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await expectClosed("dialog", "新增賽事");
  });

  it("keeps Tab inside a select above a dialog, and Escape closes only the select", async () => {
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
  });
});
