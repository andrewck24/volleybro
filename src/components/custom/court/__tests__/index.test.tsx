import { Court, PlayerCard } from "@/components/custom/court";
import { render, screen } from "@testing-library/react";

const player = { id: "1", name: "樣本球員", number: 14, position: "MB" };

describe("Court", () => {
  it("gives a free-height court fixed card text sizes, because WebKit applies CSS zoom to container units twice", () => {
    render(
      <Court isHeightConstrained={false}>
        <PlayerCard
          player={player}
          toggled={false}
          list="starting"
          courtPosition={1}
          onClick={() => {}}
        />
      </Court>,
    );

    expect(screen.getByText("14")).toHaveClass(
      "group-data-[height=free]/court:text-[2.45rem]",
    );
    expect(screen.getByText("MB")).toHaveClass(
      "group-data-[height=free]/court:text-[1.25rem]",
    );
  });
});
