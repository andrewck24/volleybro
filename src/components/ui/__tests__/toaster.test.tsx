import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { Toaster } from "@/components/ui/toaster";
import { useToast } from "@/components/ui/use-toast";
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("Toaster", () => {
  it("closes only the message when Escape is pressed inside it", async () => {
    const user = userEvent.setup();
    const { result } = renderHook(useToast);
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
    act(
      () => void result.current.toast({ title: "連線異常", variant: "error" }),
    );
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

  it("shows one message at a time, a notice quietly and an error as an alert", async () => {
    render(<Toaster />);
    const { result } = renderHook(useToast);
    act(() => void result.current.toast({ title: "已儲存" }));
    const notice = await screen.findByRole("dialog", { name: "已儲存" });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    act(
      () => void result.current.toast({ title: "連線異常", variant: "error" }),
    );
    const error = await screen.findByRole("alertdialog", { name: "連線異常" });
    expect(await screen.findByRole("alert")).toHaveTextContent("連線異常");
    await waitFor(() => expect(notice).not.toBeInTheDocument());

    await userEvent.click(
      within(error).getByRole("button", { name: "關閉通知" }),
    );
    await waitFor(() => expect(error).not.toBeInTheDocument());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
