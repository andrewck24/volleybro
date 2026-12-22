import { visibleShowcaseText } from "./design-system-search";

describe("visibleShowcaseText", () => {
  it("keeps reader-facing copy and inline names while excluding code examples", () => {
    const text = visibleShowcaseText(
      "<main><h3>InteractiveFlowchart</h3><p>Highlights <code>Pele</code>.</p><pre><code>sidebar={{ tabs: [] }} // New peer tab</code></pre></main>",
    );

    expect(text).toContain("InteractiveFlowchart");
    expect(text).toContain("Highlights");
    expect(text).toContain("Pele");
    expect(text).not.toContain("sidebar");
    expect(text).not.toContain("New peer tab");
  });
});
