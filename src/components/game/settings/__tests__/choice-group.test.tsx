import { Choice } from "@/components/game/settings/choice-group";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

it("explains an unavailable choice without selecting it and returns focus after Escape", async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  render(
    <Dialog open>
      <DialogContent>
        <DialogTitle>賽制</DialogTitle>
        <Choice
          isChosen={false}
          disabledReason="已開始第 2 局"
          onClick={onSelect}
        >
          一局
        </Choice>
      </DialogContent>
    </Dialog>,
  );
  const choice = screen.getByRole("button", { name: "一局" });
  expect(choice).toHaveAttribute("aria-disabled", "true");
  expect(choice).toHaveAccessibleDescription("已開始第 2 局");
  await user.tab();
  expect(choice).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(onSelect).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog", { name: "賽制" })).toBeInTheDocument();
  expect(
    screen.getByText("已開始第 2 局", {
      selector: '[data-slot="popover-content"] *',
    }),
  ).toBeVisible();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(choice).toHaveFocus());
  expect(screen.getByRole("dialog", { name: "賽制" })).toBeInTheDocument();
  await user.keyboard(" ");
  expect(
    screen.getByText("已開始第 2 局", {
      selector: '[data-slot="popover-content"] *',
    }),
  ).toBeVisible();
  await user.keyboard("{Escape}");
  await user.click(choice);
  expect(
    screen.getByText("已開始第 2 局", {
      selector: '[data-slot="popover-content"] *',
    }),
  ).toBeVisible();
  expect(onSelect).not.toHaveBeenCalled();
});
