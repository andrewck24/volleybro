import { LiberoReplaceDialog } from "@/components/team/lineup/panel/options/libero-replace";
import { Dialog } from "@/components/ui/dialog";
import { lineupActions } from "@/lib/features/team/lineup-slice";
import { makeStore } from "@/lib/redux/store";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";

const lineup = {
  options: { liberoReplaceMode: 0, liberoReplacePosition: "" },
  starting: [],
  liberos: [],
  substitutes: [],
};

describe("LiberoReplaceDialog", () => {
  it("shows a label or a placeholder in each select, never the stored value", async () => {
    const store = makeStore();
    store.dispatch(lineupActions.initialize([lineup] as never));
    render(
      <Provider store={store}>
        <Dialog defaultOpen>
          <LiberoReplaceDialog onSuccess={jest.fn()} />
        </Dialog>
      </Provider>,
    );
    const mode = await screen.findByRole("combobox", { name: "替換模式" });
    const position = screen.getByRole("combobox", { name: "替換對象" });
    expect(mode).toHaveTextContent("手動替換");
    expect(position).toHaveTextContent("選擇替換對象");

    await userEvent.click(mode);
    await userEvent.click(
      await screen.findByRole("option", { name: "自動替換" }),
    );

    await waitFor(() => expect(mode).toHaveTextContent("自動替換"));
  });
});
