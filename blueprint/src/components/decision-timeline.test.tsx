import { render, screen } from "@testing-library/react";

import type { DecisionRecord } from "@/lib/decision-record";

import { DecisionTimeline } from "./decision-timeline";

const decision = {
  schemaVersion: 2 as const,
  id: "APP-0001",
  title: "Keep workflow repository-owned",
  capabilities: ["platform/design-system"],
  decision: "Use a repository-owned workflow contract.",
} satisfies DecisionRecord;

describe("DecisionTimeline layout", () => {
  it("places full-mode records in the open timeline", () => {
    render(<DecisionTimeline decisions={[decision]} />);

    expect(screen.getByText(decision.title)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /APP-0001/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("renders nothing for an empty capability result", () => {
    const { container } = render(<DecisionTimeline decisions={[]} />);

    expect(container).toBeEmptyDOMElement();
  });
});

it("scrolls to the App decision named in the location hash", () => {
  const priorScroll = HTMLElement.prototype.scrollIntoView;
  const frame = jest
    .spyOn(window, "requestAnimationFrame")
    .mockImplementation((callback) => {
      callback(0);
      return 1;
    });
  HTMLElement.prototype.scrollIntoView = jest.fn();
  window.location.hash = "#app-0001";
  try {
    render(<DecisionTimeline decisions={[{ ...decision, id: "APP-0001" }]} />);
    expect(
      screen.getByRole("button", { name: /APP-0001/ }),
    ).toBeInTheDocument();
    expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalled();
  } finally {
    HTMLElement.prototype.scrollIntoView = priorScroll;
    frame.mockRestore();
    window.history.replaceState(null, "", window.location.pathname);
  }
});
