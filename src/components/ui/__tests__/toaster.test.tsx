import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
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
  it("announces an error above an open drawer and closes without closing the drawer", async () => {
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
    await screen.findByRole("dialog", { name: "抽屜" });

    act(() => void toast({ title: "連線異常", variant: "error" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("連線異常");

    await closeToast("連線異常");

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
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
