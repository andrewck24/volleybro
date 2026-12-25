import { render, screen } from "@testing-library/react";

import { DecisionCard } from "@/components/decision-card";
import { Accordion } from "@/components/ui/accordion";
import type { DecisionRecord } from "@/lib/decision-record";

function renderFull(card: DecisionRecord) {
  return render(
    <div className="not-prose relative my-6 pl-8 before:absolute before:inset-y-3 before:left-3 before:w-px before:bg-border">
      <Accordion type="multiple" defaultValue={[card.id]}>
        <DecisionCard record={card} isOpen />
      </Accordion>
    </div>,
  );
}

const fullRecord = {
  schemaVersion: 2 as const,
  id: "APP-0001",
  title: "Keep `DecisionRecord` canonical",
  capabilities: ["platform/design-system"],
  context: "Routes select records by `capabilities`.",
  decision: "Use `DecisionRecord` as the canonical input.",
  alternatives: [
    {
      option: "Make `Symphony` own delivery policy",
      reason: "It would couple durable workflow knowledge to the `runtime`.",
    },
  ],
  consequences: ["All fields stay available to `readers`."],
  revisitTriggers: ["A `repository` cannot express its delivery policy."],
  originChange: "full-rendering",
} satisfies DecisionRecord;

describe("DecisionCard", () => {
  it("keeps the anchor id that hash links target", () => {
    const { container } = renderFull(fullRecord);

    expect(container.innerHTML).toMatch(/ id="app-0001"/);
  });

  it("renders every record field in order and preserves inline code", () => {
    const { container } = renderFull(fullRecord);

    expect(screen.getByText("platform/design-system")).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("heading", { level: 4 })
        .map((heading) => heading.textContent),
    ).toEqual([
      "Context",
      "Decision",
      "Alternatives not chosen",
      "Consequences",
      "Revisit triggers",
    ]);
    expect(
      screen.getAllByText("DecisionRecord").map((element) => element.tagName),
    ).toEqual(["CODE", "CODE"]);
    for (const value of [
      "capabilities",
      "Symphony",
      "runtime",
      "readers",
      "repository",
    ]) {
      expect(screen.getByText(value)).toHaveProperty("tagName", "CODE");
    }
    expect(container).toHaveTextContent("Keep DecisionRecord canonical");
    expect(container).toHaveTextContent(
      "Routes select records by capabilities.",
    );
    expect(container).toHaveTextContent(
      "Use DecisionRecord as the canonical input.",
    );
    expect(container).toHaveTextContent("Make Symphony own delivery policy");
    expect(container).toHaveTextContent(
      "It would couple durable workflow knowledge to the runtime.",
    );
    expect(container).toHaveTextContent(
      "All fields stay available to readers.",
    );
    expect(container).toHaveTextContent(
      "A repository cannot express its delivery policy.",
    );
    expect(
      screen.getByText("Origin Change: full-rendering"),
    ).toBeInTheDocument();
  });

  it("marks a superseded record", () => {
    renderFull({ ...fullRecord, supersededBy: "APP-0002" });

    expect(screen.getByText("Superseded by APP-0002")).toBeInTheDocument();
  });

  it("renders authored strong text", () => {
    renderFull({
      ...fullRecord,
      decision: "Use **one canonical** input.",
    });

    expect(screen.getByText("one canonical")).toHaveProperty(
      "tagName",
      "STRONG",
    );
  });
});
