import { Calendar } from "@/components/ui/calendar";
import { fireEvent, render, screen } from "@testing-library/react";

it("shows twelve years around the current year", () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 0, 1));

  try {
    render(<Calendar defaultMonth={new Date(2026, 0, 1)} />);
    fireEvent.click(screen.getByRole("button", { name: "January 2026" }));

    expect(
      screen.getByRole("button", { name: "2021 - 2032" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "2021" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "2032" })).toBeInTheDocument();
  } finally {
    jest.useRealTimers();
  }
});
