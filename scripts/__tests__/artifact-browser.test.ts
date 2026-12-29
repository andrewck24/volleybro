import assert from "node:assert/strict";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import test from "node:test";
import { chromium } from "@playwright/test";
import { buildTour } from "../artifact/code-tour.ts";
import { comparisonPage, SIZES } from "../capture/publish.ts";
import { commitFiles, initRepository } from "./support/git-fixture.ts";

test(
  "both artifact renderers work in real Chromium at standard viewports and themes",
  {
    skip: process.env.ARTIFACT_TEST_BROWSER !== "1",
  },
  async () => {
    using repo = mkdtempDisposableSync(tmpdir() + "/artifact-browser-");
    initRepository(repo.path);
    const base = await commitFiles(
      repo.path,
      { "sample.ts": "const item = 1;\n\nconst veryLongName = '<before>';\n" },
      "base",
    );
    const head = await commitFiles(
      repo.path,
      {
        "sample.ts":
          "const item = 2;\n\nconst veryLongName = '<after>' + 'abcdefghijklmnopqrstuvwxyz'.repeat(20);\n",
      },
      "head",
    );
    const original = process.cwd();
    process.chdir(repo.path);
    let tour: string;
    try {
      tour = await buildTour(
        {
          title: "Artifact test",
          summary: "Before and after",
          risks: [],
          omissions: [],
          chapters: [
            {
              title: "Changes",
              intro: "Review",
              stops: [
                {
                  title: "Source",
                  detail: "Diff rows",
                  path: "sample.ts",
                  side: "after",
                  start: 1,
                  end: 3,
                },
              ],
            },
          ],
        },
        base,
        head,
      );
    } finally {
      process.chdir(original);
    }
    const browser = await chromium.launch({
      executablePath: process.env.ARTIFACT_CHROMIUM_PATH || undefined,
    });
    try {
      const paint = await browser.newPage();
      await paint.setContent(
        "<body style='background:#ddd'>Synthetic screen</body>",
      );
      await paint.setViewportSize(SIZES.mobile);
      const mobile = await paint.screenshot();
      await paint.setViewportSize(SIZES.desktop);
      const desktop = await paint.screenshot();
      await paint.close();
      const visual = comparisonPage(
        [
          {
            route: "Synthetic",
            before: { mobile, desktop },
            after: { mobile, desktop },
          },
        ],
        { before: base, after: head },
        "Visual diff",
      );
      for (const viewport of Object.values(SIZES))
        for (const colorScheme of ["light", "dark"] as const) {
          const mobileViewport = viewport.width === SIZES.mobile.width;
          const page = await browser.newPage({
            viewport,
            colorScheme,
            isMobile: mobileViewport,
            hasTouch: mobileViewport,
          });
          await page.setContent(tour);
          const count = await page.locator(".line").count();
          assert.equal(count, 5);
          assert.equal(await page.locator(".line.add").count(), 2);
          assert.equal(await page.locator(".line.del").count(), 2);
          assert.deepEqual(await page.locator(".line code").allTextContents(), [
            "const item = 1;",
            "const item = 2;",
            "",
            "const veryLongName = '<before>';",
            "const veryLongName = '<after>' + 'abcdefghijklmnopqrstuvwxyz'.repeat(20);",
          ]);
          const typography = await page.locator(".code").evaluate((box) => {
            const rows = [...box.querySelectorAll(".line")];
            const glyphs = rows.flatMap((row) => {
              const code = row.querySelector("code");
              if (!code?.textContent?.startsWith("const")) return [];
              const text = document
                .createTreeWalker(code, NodeFilter.SHOW_TEXT)
                .nextNode();
              if (!text?.textContent?.startsWith("const")) {
                throw new Error("Expected unchanged first glyph");
              }
              const range = document.createRange();
              range.setStart(text, 0);
              range.setEnd(text, 1);
              const glyph = range.getBoundingClientRect();
              const token = code.querySelector("span");
              if (!token) throw new Error("Expected syntax-highlight token");
              return [
                {
                  width: glyph.width,
                  height: glyph.height,
                  font: getComputedStyle(code).font,
                  tokenFont: getComputedStyle(token).font,
                },
              ];
            });
            box.scrollLeft = 100;
            return {
              glyphs,
              rowHeights: rows.map((row) => row.getBoundingClientRect().height),
              adjustment: getComputedStyle(box).getPropertyValue(
                "-webkit-text-size-adjust",
              ),
              proseAdjustment: getComputedStyle(document.body).getPropertyValue(
                "-webkit-text-size-adjust",
              ),
              scrollLeft: box.scrollLeft,
              scrollWidth: box.scrollWidth,
              clientWidth: box.clientWidth,
            };
          });
          assert.equal(typography.glyphs.length, 4);
          assert.equal(
            new Set(typography.glyphs.map((glyph) => glyph.height)).size,
            1,
          );
          const glyphWidths = typography.glyphs.map((glyph) => glyph.width);
          assert.ok(Math.max(...glyphWidths) - Math.min(...glyphWidths) <= 1);
          assert.equal(
            new Set(typography.glyphs.map((glyph) => glyph.font)).size,
            1,
          );
          for (const glyph of typography.glyphs) {
            assert.equal(glyph.tokenFont, glyph.font);
          }
          assert.equal(new Set(typography.rowHeights).size, 1);
          assert.equal(typography.adjustment, "100%");
          assert.equal(typography.proseAdjustment, "auto");
          if (mobileViewport) {
            assert.ok(typography.scrollWidth > typography.clientWidth);
            assert.ok(typography.scrollLeft > 0);
            const cdp = await page.context().newCDPSession(page);
            await cdp.send("Emulation.setPageScaleFactor", {
              pageScaleFactor: 2,
            });
            assert.equal(await page.evaluate(() => visualViewport?.scale), 2);
            await cdp.send("Emulation.setPageScaleFactor", {
              pageScaleFactor: 1,
            });
            await cdp.detach();
          }
          const keyword = page.locator(".line.add code span").first();
          assert.equal(
            await keyword.evaluate((e) => getComputedStyle(e).color),
            colorScheme === "light" ? "rgb(215, 58, 73)" : "rgb(249, 117, 131)",
          );
          assert.ok(await page.locator(".line.add").count());
          assert.ok(await page.locator(".line.del").count());
          const add = page.locator(".line.add").first();
          const del = page.locator(".line.del").first();
          assert.notEqual(
            await add.evaluate((e) => getComputedStyle(e).backgroundColor),
            await del.evaluate((e) => getComputedStyle(e).backgroundColor),
          );
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
            true,
          );
          await page.setContent(visual);
          assert.equal(await page.locator(".mobile.frame").isVisible(), true);
          await page.locator("#desktop").check();
          assert.equal(await page.locator(".desktop.frame").isVisible(), true);
          await page.locator("#curtain").check();
          await page.locator(".desktop.frame input[type=range]").fill("35");
          assert.equal(
            await page
              .locator(".desktop.frame .compare")
              .evaluate((e) =>
                getComputedStyle(e).getPropertyValue("--split").trim(),
              ),
            "35%",
          );
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
            true,
          );
          await page.close();
        }
    } finally {
      await browser.close();
    }
  },
);
