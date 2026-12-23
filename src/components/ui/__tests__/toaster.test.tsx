import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Toaster } from "@/components/ui/toaster";
import { toast } from "@/components/ui/use-toast";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const closeToast = (title: string) =>
  userEvent.click(
    within(screen.getByRole("alertdialog", { name: title })).getByRole(
      "button",
      { name: "關閉通知" },
    ),
  );

describe("Toaster", () => {
  it("announces an error above open layers and closes it without closing them", async () => {
    render(
      <>
        <Toaster />
        <Drawer defaultOpen>
          <DrawerContent>
            <DrawerTitle>抽屜</DrawerTitle>
            <Popover>
              <PopoverTrigger>選日期</PopoverTrigger>
              <PopoverContent aria-label="日期">日曆</PopoverContent>
            </Popover>
          </DrawerContent>
        </Drawer>
      </>,
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "選日期" }),
    );
    await screen.findByRole("dialog", { name: "日期" });

    act(() => void toast({ title: "連線異常", variant: "error" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("連線異常");

    await closeToast("連線異常");

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("dialog", { name: "日期" })).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "抽屜" })).toBeInTheDocument();
  });

  it("closes only the message when Escape is pressed inside it", async () => {
    const user = userEvent.setup();
    render(
      <>
        <Toaster />
        <Drawer defaultOpen>
          <DrawerContent>
            <DrawerTitle>抽屜</DrawerTitle>
          </DrawerContent>
        </Drawer>
      </>,
    );
    const drawer = await screen.findByRole("dialog", { name: "抽屜" });
    await waitFor(() => expect(drawer).toHaveFocus());
    act(() => void toast({ title: "連線異常", variant: "error" }));
    const message = await screen.findByRole("alertdialog", {
      name: "連線異常",
    });
    act(() =>
      within(message).getByRole("button", { name: "關閉通知" }).focus(),
    );

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("dialog", { name: "抽屜" })).toBeInTheDocument();
  });

  it("leaves focus alone when a message closes by itself after focus left it", async () => {
    render(
      <>
        <Toaster />
        <Drawer defaultOpen>
          <DrawerContent>
            <DrawerTitle>抽屜</DrawerTitle>
          </DrawerContent>
        </Drawer>
      </>,
    );
    const drawer = await screen.findByRole("dialog", { name: "抽屜" });
    await waitFor(() => expect(drawer).toHaveFocus());
    let shown: ReturnType<typeof toast>;
    act(() => {
      shown = toast({ title: "連線異常", variant: "error" });
    });
    const message = await screen.findByRole("alertdialog", {
      name: "連線異常",
    });
    const close = within(message).getByRole("button", { name: "關閉通知" });
    act(() => close.focus());
    act(() => close.blur());
    await act(() => new Promise((resolve) => setTimeout(resolve)));

    act(() => shown.dismiss());

    await waitFor(() => expect(message).not.toBeInTheDocument());
    expect(document.body).toHaveFocus();
  });

  it("replaces the message on show and does not bring it back", async () => {
    render(<Toaster />);
    act(() => void toast({ title: "第一則", variant: "error" }));
    act(() => void toast({ title: "第二則", variant: "error" }));

    expect(
      await screen.findByRole("alertdialog", { name: "第二則" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("alertdialog", { name: "第一則" }),
    ).not.toBeInTheDocument();

    await closeToast("第二則");

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
  });
});
