import { pressAndroidBack } from "@test/support/dom/android-back";

import {
  SummaryDrawerCard,
  type SummaryDrawerState,
} from "@/components/game/summary-drawer";
import { ActionButton } from "@/components/layout/nav/action-button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { server } from "@test/support/msw/server";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useState } from "react";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

const RallyDrawer = () => {
  const [state, setState] = useState<SummaryDrawerState>("idle");
  return (
    <SummaryDrawerCard
      entries={[]}
      totalEntries={0}
      players={[]}
      state={state}
      onToggle={() => setState(state === "idle" ? "expanded" : "idle")}
    />
  );
};

describe("Android back gesture", () => {
  it.each([
    ["date picker", "比賽日期", ["grid"]],
    ["scoring editor", /賽制/, ["dialog", { name: "賽制" }]],
  ] as const)(
    "closes the %s before the new-game drawer",
    async (_, opener, [role, options]) => {
      server.use(
        http.get("/api/teams/team-1", () =>
          HttpResponse.json({ id: "team-1", name: "測試隊伍", lineups: [] }),
        ),
        http.get("/api/teams/team-1/players", () => HttpResponse.json([])),
      );
      const user = userEvent.setup();
      render(
        <SwrIsolation>
          <ActionButton teamId="team-1" />
        </SwrIsolation>,
      );
      await user.click(screen.getByRole("button", { name: "新增賽事" }));
      await user.click(await screen.findByText("編輯資訊"));
      await user.click(await screen.findByRole("button", { name: opener }));
      const content = await screen.findByRole(role, options);

      pressAndroidBack();
      await waitFor(() => expect(content).not.toBeInTheDocument());
      const drawer = screen.getByRole("dialog");

      pressAndroidBack();
      await waitFor(() => expect(drawer).not.toBeInTheDocument());
    },
  );

  it("collapses the rally list each time it was expanded, then leaves the page", async () => {
    const leavePage = jest.spyOn(window.history, "back").mockImplementation();
    const user = userEvent.setup();
    render(<RallyDrawer />);

    for (let round = 0; round < 3; round++) {
      await user.click(screen.getByRole("button", { name: "展開逐球紀錄" }));
      pressAndroidBack();
      expect(
        screen.getByRole("button", { name: "展開逐球紀錄" }),
      ).toBeInTheDocument();
    }
    expect(leavePage).not.toHaveBeenCalled();

    pressAndroidBack();
    expect(leavePage).toHaveBeenCalledTimes(1);
    leavePage.mockRestore();
  });

  it("leaves the page when a dialog is open above the collapsed rally list", async () => {
    const leavePage = jest.spyOn(window.history, "back").mockImplementation();
    render(
      <>
        <RallyDrawer />
        <Dialog defaultOpen>
          <DialogContent>
            <DialogTitle>數據總覽</DialogTitle>
          </DialogContent>
        </Dialog>
      </>,
    );
    const dialog = await screen.findByRole("dialog", { name: "數據總覽" });

    pressAndroidBack();

    expect(leavePage).toHaveBeenCalledTimes(1);
    expect(dialog).toBeInTheDocument();
    leavePage.mockRestore();
  });
});
