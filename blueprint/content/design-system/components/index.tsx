import { InteractiveFlowchart } from "@/components/interactive-flowchart";

const flowchartSource =
  'flowchart TB\n  propose["Propose"]\n  review["Review"]\n  gate{"Approved?"}\n  merge["Merge\\nPR → main (integration)"]\n  ship["Ship"]\n  propose --> |"open PR"| review\n  review --> gate\n  gate --> |"yes"| merge\n  merge --> |"version PR + release gates"| ship\n  gate -.-> |"changes"| propose';

export const flowchartDetails: Record<string, { title: string; body: string }> =
  {
    propose: {
      title: "Propose",
      body: "An author opens a change proposal and drafts the design intent.",
    },
    review: {
      title: "Review",
      body: "Reviewers comment on the proposal and request changes as needed.",
    },
    gate: {
      title: "Approved?",
      body: "The decision point: reviewers either approve or send it back for changes.",
    },
    merge: {
      title: "Merge",
      body: "Once approved, the delivery batch merges into main; integration does not deploy production.",
    },
    ship: {
      title: "Ship",
      body: "An authorized version PR fixes the release revision; candidate checks, promotion and production smoke precede successful release.",
    },
  };

export default function ComponentLibraryShowcase() {
  return (
    <div>
      <h1>Component Library</h1>
      <p>
        Every kept blueprint component rendered with representative sample
        props. Use this page as a living-docs and visual-verification surface
        across light and dark themes.
      </p>

      <h2 id="flowchart">Flowchart</h2>

      <h3>InteractiveFlowchart</h3>
      <InteractiveFlowchart
        source={flowchartSource}
        details={flowchartDetails}
      />
    </div>
  );
}

export const toc = [{ title: "Flowchart", url: "#flowchart", depth: 2 }];
