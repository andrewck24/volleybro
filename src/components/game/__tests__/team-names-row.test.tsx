import { TeamNamesRow } from "@/components/game/settings/info-form";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

it.each([
  ["海風", "山城", "隊伍資訊 我方 海風市排球隊 海風 對手 山城區排球隊 山城"],
  ["海風", undefined, "隊伍資訊 我方 海風市排球隊 海風 對手 山城區排球隊"],
  [undefined, undefined, "隊伍資訊 我方 海風市排球隊 對手 山城區排球隊"],
])(
  "announces both sides and opens one editor with short names %j and %j",
  async (homeNickname, awayNickname, accessibleName) => {
    const user = userEvent.setup();
    render(
      <TeamNamesRow
        teams={{
          home: { name: "海風市排球隊", nickname: homeNickname },
          away: { name: "山城區排球隊", nickname: awayNickname },
        }}
      />,
    );

    const row = screen.getByRole("button", { name: accessibleName });
    expect(screen.getAllByRole("button")).toHaveLength(1);
    for (const [nickname, text] of [
      [homeNickname, "海風"],
      [awayNickname, "山城"],
    ]) {
      if (nickname) expect(within(row).getByText(text!)).toBeVisible();
      else expect(within(row).queryByText(text!)).not.toBeInTheDocument();
    }

    await user.click(row);
    const editor = within(screen.getByRole("dialog", { name: "隊伍資訊" }));
    expect(editor.getByLabelText("我方名稱")).toHaveValue("海風市排球隊");
    expect(editor.getByLabelText("對手名稱")).toHaveValue("山城區排球隊");
  },
);
