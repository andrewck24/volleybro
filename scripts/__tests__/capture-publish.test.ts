import assert from "node:assert/strict";
import test from "node:test";

import {
  publishRefusal,
  comparisonPage,
  type CaptureRun,
} from "../capture/publish.ts";

const run = (commit: string, ...screens: string[]): CaptureRun => ({
  commit,
  screens: screens.map((route) => ({ route, image: `${route}.png` })),
});

const publishable = {
  before: run("base", "/home", "/team/1"),
  after: run("head", "/home", "/team/1"),
  localHead: "head",
  pull: { state: "open", headSha: "head", baseSha: "base" },
  isAncestor: () => true,
};

test("publishing is allowed for matching runs of the open PR head", () => {
  assert.equal(publishRefusal(publishable), null);
});

test("publishing is refused when both runs captured the PR head", () => {
  assert.match(
    publishRefusal({ ...publishable, before: publishable.after }) ?? "",
    /same commit.*capture before again/i,
  );
});

test("publishing is refused when a run was not recorded", () => {
  assert.match(
    publishRefusal({ ...publishable, before: null }) ?? "",
    /no recorded before run/,
  );
  assert.match(
    publishRefusal({ ...publishable, after: null }) ?? "",
    /no recorded after run/,
  );
});

test("publishing is refused when the screen lists differ", () => {
  for (const after of [
    run("head", "/home"),
    run("head", "/home", "/team/2"),
    run("head", "/team/1", "/home"),
  ]) {
    assert.match(
      publishRefusal({ ...publishable, after }) ?? "",
      /screen lists differ/,
    );
  }
});

test("publishing is refused when the after run is not the local HEAD", () => {
  assert.match(
    publishRefusal({
      ...publishable,
      after: run("older", "/home", "/team/1"),
    }) ?? "",
    /after run captured older/,
  );
});

test("publishing is refused when the PR head is not the local HEAD", () => {
  assert.match(
    publishRefusal({
      ...publishable,
      pull: { ...publishable.pull, headSha: "pushed" },
    }) ?? "",
    /PR head is pushed/,
  );
});

test("publishing is refused when the PR is not open", () => {
  assert.match(
    publishRefusal({
      ...publishable,
      pull: { ...publishable.pull, state: "closed" },
    }) ?? "",
    /PR is closed/,
  );
});

test("the page embeds each pair with alt text and a range input", () => {
  const html = comparisonPage(
    [
      {
        route: "/home?tab=<a>",
        before: Buffer.from("b"),
        after: Buffer.from("a"),
      },
      { route: "/team/1", before: Buffer.from("c"), after: Buffer.from("d") },
    ],
    { before: "base", after: "head" },
  );

  const embedded = (bytes: string) =>
    `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
  for (const bytes of ["a", "b", "c", "d"]) {
    assert.ok(html.includes(embedded(bytes)));
  }
  assert.ok(html.includes('alt="Before: /team/1"'));
  assert.ok(html.includes('alt="After: /team/1"'));
  assert.ok(html.includes("/home?tab=&lt;a&gt;"));
  assert.ok(!html.includes("<a>"));
  assert.equal(html.match(/<input type="range"/g)?.length, 2);
  assert.ok(!/(src|href)="https?:/.test(html));
});
