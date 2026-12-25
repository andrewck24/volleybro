import { pressAndroidBack } from "@test/support/dom/android-back";

import {
  SummaryDrawerCard,
  type SummaryDrawerState,
} from "@/components/game/summary-drawer";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

const RallyDrawer = () => {
  const [state, setState] = useState<SummaryDrawerState>("idle");
  return (
    <SummaryDrawerCard
      entries={[]}
      totalEntries={0}
      players={[]}
      state={state}
      onToggle={() => setState((s) => (s === "idle" ? "expanded" : "idle"))}
    />
  );
};

describe("SummaryDrawerCard with the Android back gesture", () => {
  it("collapses the expanded rally list even on a gesture the page cannot refuse, then leaves the page", async () => {
    const leavePage = vi
      .spyOn(window.history, "back")
      .mockImplementation(() => {});
    const user = userEvent.setup();
    render(<RallyDrawer />);

    for (const canBeRefused of [true, false, true]) {
      await user.click(screen.getByRole("button", { name: "展開逐球紀錄" }));
      pressAndroidBack({ canBeRefused });
      expect(
        screen.getByRole("button", { name: "展開逐球紀錄" }),
      ).toBeInTheDocument();
    }
    expect(leavePage).not.toHaveBeenCalled();

    pressAndroidBack();
    expect(leavePage).toHaveBeenCalledTimes(1);
    leavePage.mockRestore();
  });
});
