import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import type { DecisionRecord } from "@/lib/decision-record";

import { DecisionTimeline } from "./decision-timeline";

const decision = {
  schemaVersion: 2 as const,
  id: "APP-0001",
  title: "Keep workflow repository-owned",
  capabilities: ["platform/design-system"],
  decision: "Use a repository-owned workflow contract.",
} satisfies DecisionRecord;

const decisions = ["APP-0001", "APP-0002", "APP-0003"].map((id) => ({
  ...decision,
  id,
  decision: `Decision text of ${id}`,
}));

const trigger = (id: string) =>
  screen.getByRole("button", { name: new RegExp(id) });
const expanded = () =>
  screen
    .getAllByRole("button")
    .map((button) => button.getAttribute("aria-expanded"));

const priorScroll = HTMLElement.prototype.scrollIntoView;
const scrolled: string[] = [];

beforeEach(() => {
  scrolled.length = 0;
  HTMLElement.prototype.scrollIntoView = jest.fn(function (this: HTMLElement) {
    scrolled.push(this.id);
  });
});

afterEach(() => {
  HTMLElement.prototype.scrollIntoView = priorScroll;
  window.history.replaceState(null, "", window.location.pathname);
});

function changeHash(hash: string) {
  act(() => {
    window.history.replaceState(null, "", hash);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

describe("DecisionTimeline", () => {
  it("starts with every record closed and its text kept in the document", () => {
    render(<DecisionTimeline decisions={decisions} />);

    expect(expanded()).toEqual(["false", "false", "false"]);
    expect(screen.getByText("Decision text of APP-0001")).not.toBeVisible();
    expect(scrolled).toEqual([]);
  });

  it("opens and closes each record on its own", () => {
    render(<DecisionTimeline decisions={decisions} />);

    fireEvent.click(trigger("APP-0001"));
    fireEvent.click(trigger("APP-0002"));
    expect(screen.getByText("Decision text of APP-0001")).toBeVisible();
    fireEvent.click(trigger("APP-0001"));

    expect(expanded()).toEqual(["false", "true", "false"]);
    expect(screen.getByText("Decision text of APP-0001")).not.toBeVisible();
  });

  it("opens and scrolls to the record the address names", async () => {
    window.history.replaceState(null, "", "#app-0002");
    render(<DecisionTimeline decisions={decisions} />);

    expect(expanded()).toEqual(["false", "true", "false"]);
    await waitFor(() => expect(scrolled).toEqual(["app-0002"]));
  });

  it("adds the record a hash change names to those the reader opened", async () => {
    render(<DecisionTimeline decisions={decisions} />);
    fireEvent.click(trigger("APP-0001"));

    changeHash("#app-0003");

    expect(expanded()).toEqual(["true", "false", "true"]);
    await waitFor(() => expect(scrolled).toEqual(["app-0003"]));
  });

  it("reopens a closed record when its address is followed again", () => {
    window.history.replaceState(null, "", "#app-0002");
    render(<DecisionTimeline decisions={decisions} />);
    fireEvent.click(trigger("APP-0002"));

    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });

    expect(expanded()).toEqual(["false", "true", "false"]);
  });

  it("scrolls only after the opening animation of the record ends", async () => {
    let finish = () => {};
    const finished = new Promise<void>((resolve) => {
      finish = resolve;
    });
    HTMLElement.prototype.getAnimations = () => [
      { finished } as unknown as Animation,
    ];
    render(<DecisionTimeline decisions={decisions} />);

    changeHash("#app-0002");
    expect(scrolled).toEqual([]);
    await act(async () => finish());

    expect(scrolled).toEqual(["app-0002"]);
    Reflect.deleteProperty(HTMLElement.prototype, "getAnimations");
  });

  it("renders nothing for an empty capability result", () => {
    const { container } = render(<DecisionTimeline decisions={[]} />);

    expect(container).toBeEmptyDOMElement();
  });
});
