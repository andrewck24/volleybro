import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { fromMarkdown } from "mdast-util-from-markdown";
import { checkDesignDocument } from "../design-document.ts";
import { designSections } from "../../blueprint/src/lib/design-sections.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const source = await readFile(path.join(root, "DESIGN.md"), "utf8");
const css = await readFile(path.join(root, "src/app/globals.css"), "utf8");

async function designFixture(t: TestContext) {
  const temp = await mkdtemp(path.join(os.tmpdir(), "design-document-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  await mkdir(path.join(temp, "src/app"), { recursive: true });
  await writeFile(path.join(temp, "src/app/globals.css"), css);
  await writeFile(path.join(temp, "DESIGN.md"), source);
  return temp;
}

test("the normative light/dark palette agrees with resolved runtime tokens", async (t) => {
  const temp = await designFixture(t);
  await checkDesignDocument(temp, { write: true });
  await checkDesignDocument(temp);
  for (const key of ["primary", "dark-primary-text"]) {
    await writeFile(
      path.join(temp, "DESIGN.md"),
      source.replace(new RegExp(`^  ${key}: .+$`, "m"), `  ${key}: "#fff"`),
    );
    await assert.rejects(checkDesignDocument(temp), new RegExp(key));
  }
  await writeFile(
    path.join(temp, "DESIGN.md"),
    source.replace(/^  dark-primary-text: .+\n/m, ""),
  );
  await assert.rejects(checkDesignDocument(temp), /dark-primary-text/);
});

test("a sidecar becomes stale when its authoritative motion extension changes", async (t) => {
  const temp = await designFixture(t);
  await assert.rejects(checkDesignDocument(temp), /Missing or invalid/);
  await checkDesignDocument(temp, { write: true });
  await checkDesignDocument(temp);
  await writeFile(
    path.join(temp, "DESIGN.md"),
    source.replace("value: 500ms", "value: 750ms"),
  );
  await assert.rejects(checkDesignDocument(temp), /stale/);
  await checkDesignDocument(temp, { write: true });
  const sidecar = JSON.parse(
    await readFile(path.join(temp, ".impeccable/design.json"), "utf8"),
  );
  assert.equal(sidecar.extensions.motion[0].value, "750ms");
  await checkDesignDocument(temp);
});

test("section routing preserves fenced examples and each chapter's content", () => {
  const tree = fromMarkdown(
    "# Title\n\n## Overview\n\nIntro.\n\n```md\n## Not a section\n```\n\n## Colors\n\nPalette.\n",
  );
  designSections()(tree, { path: "/repo/blueprint/DESIGN.md" });
  assert.deepEqual(
    tree.children
      .filter((node) => node.type === "html")
      .map((node) => node.value),
    [
      '<section data-blueprint-design-section="Overview">',
      "</section>",
      '<section data-blueprint-design-section="Colors">',
      "</section>",
    ],
  );
  assert.equal(
    tree.children.find((node) => node.type === "code")?.value,
    "## Not a section",
  );
  const intro = tree.children.find((node) => node.type === "paragraph")
    ?.children[0];
  const palette = tree.children.findLast((node) => node.type === "paragraph")
    ?.children[0];
  assert.equal(intro?.type === "text" && intro.value, "Intro.");
  assert.equal(palette?.type === "text" && palette.value, "Palette.");
});
