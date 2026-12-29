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
    skip:
      process.env.ARTIFACT_TEST_BROWSER !== "1" &&
      "Set ARTIFACT_TEST_BROWSER=1 after installing Playwright Chromium",
  },
  async () => {
    using repo = mkdtempDisposableSync(tmpdir() + "/artifact-browser-");
    initRepository(repo.path);
    const base = await commitFiles(
      repo.path,
      {
        "sample.ts": "const item = 1;\n\nconst veryLongName = '<before>';\n",
      },
      "base",
    );
    const head = await commitFiles(
      repo.path,
      {
        "sample.ts":
          "const item = 2;\n\nconst veryLongName = '<after>' + 'abcdefghijklmnopqrstuvwxyz'.repeat(20);\n",
        "nested/deep/extra.ts": `const a = 1;\nconst long = "${"x".repeat(180)}";\nconst b = 2;\n`,
      },
      "head",
    );
    const original = process.cwd();
    process.chdir(repo.path);
    let tour: string;
    let annotatedTour: string;
    let navigationTour: string;
    let outlineTour: string;
    try {
      tour = await buildTour(
        {
          title: "Artifact test",
          summary: "Before and after",
          risks: [],
          omissions: [
            { path: "nested/deep/extra.ts", reason: "Separate fixture" },
          ],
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
      annotatedTour = await buildTour(
        {
          title: "Annotated artifact",
          summary: "Review notes",
          risks: [],
          omissions: [
            { path: "nested/deep/extra.ts", reason: "Separate fixture" },
          ],
          chapters: [
            {
              title: "Changes",
              intro: "Review",
              stops: [
                {
                  title: "Source",
                  detail: "Selected diff rows",
                  path: "sample.ts",
                  side: "after",
                  ranges: [
                    [1, 1],
                    [3, 3],
                  ],
                  annotations: [
                    {
                      range: [1, 1],
                      variant: "NOTE",
                      outline: true,
                      text: "<Primary>",
                    },
                    { range: [1, 1], variant: "TIP", text: "Secondary" },
                    { range: [1, 1], variant: "IMPORTANT", text: "Important" },
                    {
                      range: [3, 3],
                      variant: "WARNING",
                      outline: true,
                      text: "Warning",
                    },
                    {
                      range: [3, 3],
                      variant: "CAUTION",
                      outline: false,
                      text: "Destructive",
                    },
                  ],
                },
              ],
            },
          ],
        },
        base,
        head,
      );
      navigationTour = await buildTour(
        {
          title: "Navigation fixture",
          summary: "Tree and accordion",
          risks: [],
          omissions: [],
          chapters: [
            {
              title: "First chapter",
              intro: "Review",
              stops: [
                {
                  title: "First stop",
                  detail: "First change",
                  path: "sample.ts",
                  side: "after",
                  start: 1,
                  end: 1,
                },
                {
                  title: "Second stop",
                  detail: "Second change",
                  path: "sample.ts",
                  side: "after",
                  start: 3,
                  end: 3,
                },
              ],
            },
            {
              title: "Second chapter",
              intro: "Review",
              stops: [
                {
                  title: "Nested stop",
                  detail: "Nested change",
                  path: "nested/deep/extra.ts",
                  side: "after",
                  start: 1,
                  end: 1,
                },
              ],
            },
          ],
        },
        base,
        head,
      );
      outlineTour = await buildTour(
        {
          title: "Mixed width outline fixture",
          summary: "Review",
          risks: [],
          omissions: [{ path: "sample.ts", reason: "Separate fixture" }],
          chapters: [
            {
              title: "Group",
              intro: "Review",
              stops: [
                {
                  title: "Mixed row widths",
                  detail: "Actual added source",
                  path: "nested/deep/extra.ts",
                  side: "after",
                  start: 1,
                  end: 3,
                  annotations: [
                    {
                      range: [1, 3],
                      variant: "NOTE",
                      outline: true,
                      text: "Group of three rows",
                    },
                  ],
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
          const add = page.locator(".line.add").first();
          const del = page.locator(".line.del").first();
          const additionBackground = await add.evaluate(
            (e) => getComputedStyle(e).backgroundColor,
          );
          const deletionBackground = await del.evaluate(
            (e) => getComputedStyle(e).backgroundColor,
          );
          assert.notEqual(additionBackground, deletionBackground);
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
            true,
          );
          const fileNameColors = await page
            .locator(".index")
            .evaluate((index) => {
              const linked = getComputedStyle(
                index.querySelector(".file-name > a")!,
              );
              const unlinked = getComputedStyle(
                index.querySelector(".file-name > span")!,
              );
              return {
                linked: linked.color,
                unlinked: unlinked.color,
                underline: linked.textDecorationLine,
                underlineColor: linked.textDecorationColor,
                unlinkedDecoration: unlinked.textDecorationLine,
                statusModified: getComputedStyle(
                  index.querySelector(".status-M")!,
                ).color,
                statusAdded: getComputedStyle(index.querySelector(".status-A")!)
                  .color,
                foreground: getComputedStyle(document.body).color,
                counts: getComputedStyle(index.querySelector(".file-counts")!)
                  .color,
                tocColor: getComputedStyle(
                  document.querySelector(".tour-contents a")!,
                ).color,
                sourceColor: getComputedStyle(
                  document.querySelector(".stop > span a")!,
                ).color,
              };
            });
          assert.equal(fileNameColors.linked, fileNameColors.unlinked);
          assert.equal(fileNameColors.linked, fileNameColors.foreground);
          assert.notEqual(fileNameColors.counts, fileNameColors.foreground);
          assert.equal(fileNameColors.underline, "underline");
          assert.equal(fileNameColors.underlineColor, fileNameColors.linked);
          assert.equal(fileNameColors.unlinkedDecoration, "none");
          const themeAccent =
            colorScheme === "light" ? "rgb(9, 105, 218)" : "rgb(88, 166, 255)";
          const themeSuccess =
            colorScheme === "light" ? "rgb(26, 127, 55)" : "rgb(63, 185, 80)";
          assert.equal(fileNameColors.statusModified, themeAccent);
          assert.equal(fileNameColors.statusAdded, themeSuccess);
          assert.equal(fileNameColors.tocColor, themeAccent);
          assert.equal(fileNameColors.sourceColor, themeAccent);
          assert.notEqual(fileNameColors.linked, themeAccent);
          await page.setContent(annotatedTour);
          assert.equal(await page.locator(".line").count(), 4);
          assert.equal(await page.locator(".code-annotation").count(), 5);
          assert.equal(await page.locator(".code-omission").count(), 1);
          assert.equal(
            await page
              .locator(".code-omission")
              .evaluate((marker) =>
                marker.nextElementSibling?.classList.contains("del"),
              ),
            true,
          );
          assert.equal(await page.locator(".annotation-outline").count(), 2);
          assert.equal(
            await page
              .locator(".annotation-outline-start.annotation-outline-end")
              .count(),
            2,
          );
          assert.equal(
            await page.locator(".line.add.annotation-outline").count(),
            2,
          );
          assert.equal(
            await page.locator(".line.del.annotation-outline").count(),
            0,
          );
          assert.equal(
            await page
              .locator(".code-annotation.annotation-note")
              .textContent(),
            "NOTE · L1<Primary>",
          );
          assert.match(
            (await page.locator(".code-omission").textContent()) ?? "",
            /L2 · 1 after source line omitted · \+0 \/ −0 hidden diff rows/,
          );
          assert.equal(
            await page.locator(".code-omission a").getAttribute("href"),
            `https://github.com/andrewck24/volleybro/blob/${head}/sample.ts#L2`,
          );
          const annotated = page
            .locator(".line.add.annotation-outline")
            .first();
          assert.notEqual(
            await annotated.evaluate((row) => getComputedStyle(row).boxShadow),
            "none",
          );
          assert.equal(
            await annotated.evaluate(
              (row) => getComputedStyle(row).backgroundColor,
            ),
            additionBackground,
          );
          const alerts = await page
            .locator(".code-annotation")
            .evaluateAll((notes) => {
              const canvas = document.createElement("canvas");
              canvas.width = 1;
              canvas.height = 1;
              const ctx = canvas.getContext("2d");
              if (!ctx) throw new Error("Expected color canvas");
              const rgb = (color: string) => {
                ctx.clearRect(0, 0, 1, 1);
                ctx.fillStyle = color;
                ctx.fillRect(0, 0, 1, 1);
                return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
              };
              return notes.map((note) => {
                const style = getComputedStyle(note);
                const border = style.borderLeftColor;
                const title = note.querySelector("strong")!;
                const link = note.querySelector("a")!;
                const body = note.querySelector("div")!;
                return {
                  variant: title.textContent,
                  surface: rgb(style.backgroundColor),
                  card: rgb(style.getPropertyValue("--card-bg").trim()),
                  accent: rgb(border),
                  titleColor: getComputedStyle(title).color,
                  linkColor: getComputedStyle(link).color,
                  borderColor: border,
                  bodyColor: getComputedStyle(body).color,
                  foreground: getComputedStyle(document.body).color,
                  borderWidths: [
                    style.borderTopWidth,
                    style.borderRightWidth,
                    style.borderBottomWidth,
                    style.borderLeftWidth,
                  ],
                  shadow: style.boxShadow,
                };
              });
            });
          assert.deepEqual(
            alerts.map((alert) => alert.variant),
            ["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"],
          );
          assert.equal(
            new Set(alerts.map((alert) => alert.surface.join(","))).size,
            5,
          );
          const luminance = (channels: number[]) => {
            const coefficients = [0.2126, 0.7152, 0.0722];
            return channels.reduce((sum, channel, i) => {
              const value = channel / 255;
              const linear =
                value <= 0.04045
                  ? value / 12.92
                  : ((value + 0.055) / 1.055) ** 2.4;
              return sum + coefficients[i]! * linear;
            }, 0);
          };
          for (const alert of alerts) {
            for (const [i, channel] of alert.surface.entries()) {
              assert.ok(
                Math.abs(
                  channel -
                    Math.round(alert.accent[i]! * 0.07 + alert.card[i]! * 0.93),
                ) <= 1,
              );
            }
            const foreground = luminance(alert.accent);
            const background = luminance(alert.surface);
            assert.ok(
              (Math.max(foreground, background) + 0.05) /
                (Math.min(foreground, background) + 0.05) >=
                4.5,
              `${alert.variant} alert title/link contrast`,
            );
            assert.equal(alert.titleColor, alert.borderColor);
            assert.equal(alert.linkColor, alert.borderColor);
            assert.equal(alert.bodyColor, alert.foreground);
            const [top, right, bottom, left] = alert.borderWidths;
            assert.deepEqual([top, right, bottom], ["0px", "0px", "0px"]);
            assert.ok(parseFloat(left!) > 0);
            assert.equal(alert.shadow, "none");
          }
          assert.equal(
            await page
              .locator(".line.del")
              .first()
              .evaluate((row) => getComputedStyle(row).backgroundColor),
            deletionBackground,
          );
          const diffColors = await page.locator(".code").evaluate((box) => {
            const canvas = document.createElement("canvas");
            canvas.width = 1;
            canvas.height = 1;
            const ctx = canvas.getContext("2d");
            if (!ctx) throw new Error("Expected color canvas");
            return [".line.add", ".line.del"].map((selector) => {
              ctx.clearRect(0, 0, 1, 1);
              ctx.fillStyle = getComputedStyle(
                box.querySelector(selector)!,
              ).backgroundColor;
              ctx.fillRect(0, 0, 1, 1);
              return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
            });
          });
          assert.notDeepEqual(
            alerts.find((alert) => alert.variant === "TIP")?.surface,
            diffColors[0],
          );
          assert.notDeepEqual(
            alerts.find((alert) => alert.variant === "CAUTION")?.surface,
            diffColors[1],
          );
          const notesFit = await page.locator(".code").evaluate((box) => {
            box.scrollLeft = 100;
            const bounds = box.getBoundingClientRect();
            return [
              ...box.querySelectorAll(".code-annotation, .code-omission"),
            ].every((row) => {
              const rect = row.getBoundingClientRect();
              return (
                rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1
              );
            });
          });
          assert.equal(notesFit, true);
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
            true,
          );
          const networkRequests: string[] = [];
          page.on("request", (request) => {
            if (/^https?:/.test(request.url()))
              networkRequests.push(request.url());
          });
          await page.setContent(navigationTour);
          assert.equal(await page.locator(".index .tree-file").count(), 2);
          assert.equal(await page.locator(".index .tree-folder").count(), 2);
          assert.equal(
            await page.locator(".index .tree-folder details[open]").count(),
            2,
          );
          await page.locator('button[data-tree-open="false"]').click();
          assert.equal(
            await page.locator(".index .tree-folder details[open]").count(),
            0,
          );
          await page.locator('button[data-tree-open="true"]').click();
          assert.equal(
            await page.locator(".index .tree-folder details[open]").count(),
            2,
          );
          assert.equal(await page.locator(".index .file-name > ul").count(), 0);
          assert.equal(await page.locator(".index .file-stops").count(), 0);
          const treeLinks = await page
            .locator(".index .file-name a")
            .evaluateAll((links) =>
              links.map((link) => {
                const style = getComputedStyle(link);
                return {
                  title: link.textContent,
                  href: link.getAttribute("href"),
                  color: style.color,
                  equivalent: getComputedStyle(document.body).color,
                  underline: style.textDecorationLine,
                  underlineColor: style.textDecorationColor,
                };
              }),
            );
          assert.equal(treeLinks.length, 2);
          assert.deepEqual(
            Object.fromEntries(
              treeLinks.map((link) => [link.title, link.href]),
            ),
            {
              "extra.ts": "#chapter-2-stop-1",
              "sample.ts": "#chapter-1-stop-1",
            },
          );
          for (const link of treeLinks) {
            assert.equal(link.color, link.equivalent);
            assert.equal(link.underline, "underline");
            assert.equal(link.underlineColor, link.color);
            assert.notEqual(link.color, themeAccent);
          }
          assert.deepEqual(
            await page
              .locator(".tour-contents > details[open] a")
              .allTextContents(),
            ["First stop", "Second stop"],
          );
          assert.equal(
            await page
              .locator(".tour-contents a[href='#chapter-1-stop-2']")
              .count(),
            1,
          );
          assert.equal(
            await page.locator(".index a[href='#chapter-1-stop-2']").count(),
            0,
          );
          const treeLink = page.locator(".index .file-name a").first();
          await treeLink.hover();
          assert.equal(
            await treeLink.evaluate(
              (link) => getComputedStyle(link).textDecorationLine,
            ),
            "underline",
          );
          await page.keyboard.press("Tab");
          await treeLink.focus();
          assert.equal(
            await treeLink.evaluate((link) => link.matches(":focus-visible")),
            true,
          );
          assert.notEqual(
            await treeLink.evaluate(
              (link) => getComputedStyle(link).outlineStyle,
            ),
            "none",
          );

          assert.equal(
            await page.locator(".tour-contents > details").count(),
            2,
          );
          assert.equal(
            await page.locator(".tour-contents > details[open]").count(),
            1,
          );
          await page.locator(".tour-contents summary").nth(1).click();
          assert.equal(
            await page
              .locator(".tour-contents > details[open] .chapter-title")
              .textContent(),
            "Second chapter",
          );
          assert.equal(
            await page
              .locator(".tour-contents a[href='#chapter-2-stop-1']")
              .isVisible(),
            true,
          );
          for (const anchor of await page
            .locator(".index a, .tour-contents a")
            .all()) {
            const href = await anchor.getAttribute("href");
            assert.ok(href && href.startsWith("#"));
            assert.equal(await page.locator(href).count(), 1);
          }
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
            true,
          );
          assert.deepEqual(networkRequests, []);
          assert.deepEqual(
            await page.locator(".chapter-count").allTextContents(),
            ["2 stops", "1 stop"],
          );
          assert.equal(await page.locator(".tour-contents ol").count(), 0);
          assert.equal(await page.locator(".tour-contents a").count(), 3);
          const firstFile = page.locator(".tree-file").first();
          assert.equal(
            await firstFile.evaluate((file) => {
              const name = file
                .querySelector(".file-name")!
                .getBoundingClientRect();
              const status = file
                .querySelector(".file-status")!
                .getBoundingClientRect();
              return status.left >= name.right;
            }),
            true,
          );
          assert.ok(
            await page
              .locator(".tree-branches .tree-branches > li:last-child")
              .first()
              .evaluate(
                (item) =>
                  parseFloat(getComputedStyle(item, "::after").height) <
                  item.getBoundingClientRect().height,
              ),
          );
          await page.setContent(outlineTour);
          const frame = await page.locator(".code").evaluate((box) => {
            const rows = [...box.querySelectorAll(".annotation-outline")];
            const bounds = () =>
              rows.map((row) => {
                const b = row.getBoundingClientRect();
                return [b.left, b.right, b.width];
              });
            const initial = bounds();
            box.scrollLeft = box.scrollWidth;
            const end = bounds();
            const note = box
              .querySelector(".code-annotation")!
              .getBoundingClientRect();
            const viewport = box.getBoundingClientRect();
            return {
              initial,
              end,
              scrollLeft: box.scrollLeft,
              scrollWidth: box.scrollWidth,
              clientWidth: box.clientWidth,
              noteWidth: note.width,
              noteFits:
                note.left >= viewport.left - 1 &&
                note.right <= viewport.right + 1,
              viewportRight: viewport.right,
            };
          });
          assert.equal(frame.initial.length, 3);
          assert.ok(
            frame.initial.every((row) =>
              row.every(
                (value, i) => Math.abs(value - frame.initial[0]![i]!) <= 1,
              ),
            ),
          );
          assert.ok(
            frame.end.every((row) =>
              row.every((value, i) => Math.abs(value - frame.end[0]![i]!) <= 1),
            ),
          );
          assert.ok(frame.scrollWidth > frame.clientWidth);
          assert.ok(Math.abs(frame.initial[0]![2]! - frame.scrollWidth) <= 1);
          assert.ok(Math.abs(frame.end[0]![1]! - frame.viewportRight) <= 2);
          assert.ok(frame.scrollLeft > 0);
          assert.equal(frame.noteFits, true);
          assert.ok(Math.abs(frame.noteWidth - frame.clientWidth) <= 1);
          assert.equal(
            await page.locator(".annotation-outline-start").count(),
            1,
          );
          assert.equal(
            await page.locator(".annotation-outline-end").count(),
            1,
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
