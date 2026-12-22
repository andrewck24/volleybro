import assert from "node:assert/strict";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
  publishRefusal,
  comparisonPage,
  type CaptureRun,
} from "../capture/publish.ts";

import { commitFiles, git, initRepository } from "./support/git-fixture.ts";

const run = (commit: string, ...screens: string[]): CaptureRun => ({
  commit,
  screens: screens.map((route) => ({ route, image: `${route}.png` })),
});

const publishable = {
  before: run("base", "/home", "/team/1"),
  after: run("head", "/home", "/team/1"),
  localHead: "head",
  pull: { state: "open", headSha: "head" },
};

test("publishing accepts a newer origin/main commit and refuses the PR head as before", async () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "capture-publish-"));
  initRepository(repo.path);
  const base = await commitFiles(repo.path, { page: "base" }, "base");
  const head = await commitFiles(repo.path, { page: "PR" }, "PR");
  git(repo.path, "switch", "--detach", base);
  const main = await commitFiles(repo.path, { page: "main" }, "new main");
  git(repo.path, "update-ref", "refs/remotes/origin/main", main);
  const after = { ...publishable.after, commit: head };
  const inputs = {
    after,
    localHead: head,
    pull: { state: "open", headSha: head },
  };
  const original = process.cwd();
  process.chdir(repo.path);
  try {
    assert.equal(
      publishRefusal({ ...inputs, before: { ...after, commit: main } }),
      null,
    );
    assert.match(
      publishRefusal({ ...inputs, before: after }) ?? "",
      /not in origin\/main history.*git fetch origin main/,
    );
  } finally {
    process.chdir(original);
  }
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
      pull: { state: "open", headSha: "pushed" },
    }) ?? "",
    /PR head is pushed/,
  );
});

test("publishing is refused when the PR is not open", () => {
  assert.match(
    publishRefusal({
      ...publishable,
      pull: { state: "closed", headSha: "head" },
    }) ?? "",
    /PR is closed/,
  );
});

test(
  "the page starts in slider mode and switches every pair to separate columns",
  {
    skip:
      process.env.CAPTURE_TEST_BROWSER !== "1" &&
      "Set CAPTURE_TEST_BROWSER=1 after installing Playwright Chromium",
  },
  async () => {
    const { chromium } = await import("@playwright/test");
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9VcAAAAASUVORK5CYII=",
      "base64",
    );
    const routes = ["/home", "/team/1"];
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({
        offline: true,
        viewport: { width: 390, height: 800 },
      });
      await page.setContent(
        comparisonPage(
          routes.map((route) => ({ route, before: png, after: png })),
          { before: "base", after: "head" },
        ),
      );
      const modes = page.locator('role=group[name="View"]');
      assert.equal(await modes.locator("role=radio").count(), 2);
      assert.ok(await modes.locator('role=radio[name="Slider"]').isChecked());
      assert.equal(await page.locator("role=slider").count(), routes.length);

      await modes.locator('role=radio[name="Side by side"]').check();
      assert.equal(await page.locator("role=slider").count(), 0);
      for (const route of routes) {
        const before = page.locator(`role=img[name="Before: ${route}"]`);
        const after = page.locator(`role=img[name="After: ${route}"]`);
        assert.equal(
          await before.evaluate(
            (img) => (img as HTMLImageElement).naturalWidth,
          ),
          1,
        );
        assert.equal(
          await after.evaluate((img) => (img as HTMLImageElement).naturalWidth),
          1,
        );
        const left = await before.boundingBox();
        const right = await after.boundingBox();
        assert.ok(left && right);
        assert.equal(left.y, right.y);
        assert.ok(left.x + left.width <= right.x);
        assert.ok(right.x + right.width <= 390);
        for (const image of [before, after]) {
          await image.scrollIntoViewIfNeeded();
          assert.ok(
            await image.evaluate((img) => {
              const { left, right, top, height } = img.getBoundingClientRect();
              const middle = top + height / 2;
              return [left + 1, right - 1].every(
                (edge) => document.elementFromPoint(edge, middle) === img,
              );
            }),
          );
        }
      }
    } finally {
      await browser.close();
    }
  },
);

test("the page embeds both images per pair and escapes routes and commits", () => {
  const html = comparisonPage(
    [
      {
        route: '/home?tab=<a>&x="y"',
        before: Buffer.from("b"),
        after: Buffer.from("a"),
      },
      { route: "/team/1", before: Buffer.from("c"), after: Buffer.from("d") },
    ],
    { before: "<base>", after: "<head-sha>" },
  );

  const embedded = (bytes: string) =>
    `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
  for (const bytes of ["a", "b", "c", "d"]) {
    assert.ok(html.includes(embedded(bytes)));
  }
  assert.ok(html.includes('alt="Before: /team/1"'));
  assert.ok(html.includes('alt="After: /team/1"'));
  assert.ok(
    html.includes('alt="After: /home?tab=&lt;a&gt;&amp;x=&quot;y&quot;"'),
  );
  assert.ok(!html.includes("<a>"));
  assert.match(html, /<code>&lt;base&gt;<\/code>/);
  assert.match(html, /<code>&lt;head-sha&gt;<\/code>/);
  assert.equal(html.match(/<input type="range"/g)?.length, 2);
  assert.ok(!/(src|href)="https?:/.test(html));
});
