import { readFileSync } from "node:fs";
const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};

export const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (character) => HTML_ESCAPES[character] ?? character);

const license = readFileSync(
  new URL("../capture/visual-diff/LICENSE", import.meta.url),
  "utf8",
);

const commonStyle = readFileSync(
  new URL("./shell.css", import.meta.url),
  "utf8",
);

export function artifactPage({
  title,
  commits,
  css,
  content,
  script = "",
}: {
  title: string;
  commits: { before: string; after: string };
  css: string;
  content: string;
  script?: string;
}) {
  const heading = escapeHtml(title);
  const short = (commit: string) => escapeHtml(commit.slice(0, 7));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${heading}</title>
<style>/*\n${license}*/\n${commonStyle}
${css}</style>
</head>
<body>
<article>
<header>
<h1>${heading}</h1>
<div class="revs" title="Before ${escapeHtml(commits.before)}, after ${escapeHtml(commits.after)}"><span class="rev-before">before@${short(commits.before)}</span><span aria-hidden="true">&larr;</span><span class="rev-after">after@${short(commits.after)}</span></div>
</header>
${content}
</article>
${script ? `<script>${script}</script>` : ""}
</body>
</html>
`;
}
