type Row = {
  kind: "add" | "del" | "context";
  hunk: number;
  before?: number;
  after?: number;
  text: string;
};

export function diffRows(patch: string): Row[] {
  let before = 0,
    after = 0,
    inHunk = false;
  let hunkIndex = 0;
  const rows: Row[] = [];
  for (const line of patch.split("\n")) {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunk) {
      before = Number(hunk[1]);
      after = Number(hunk[2]);
      inHunk = true;
      hunkIndex++;
      continue;
    }
    if (!inHunk) continue;
    const marker = line[0];
    if (marker === "+")
      rows.push({
        kind: "add",
        hunk: hunkIndex,
        after: after++,
        text: line.slice(1),
      });
    else if (marker === "-")
      rows.push({
        kind: "del",
        hunk: hunkIndex,
        before: before++,
        text: line.slice(1),
      });
    else if (marker === " ")
      rows.push({
        kind: "context",
        hunk: hunkIndex,
        before: before++,
        after: after++,
        text: line.slice(1),
      });
    else if (marker !== "\\") inHunk = false;
  }
  return rows;
}
