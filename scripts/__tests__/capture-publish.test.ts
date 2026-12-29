import sharp from "sharp";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import type { BrowserContextOptions, Page } from "@playwright/test";

import {
  publishRefusal,
  imageRefusal,
  comparisonPage,
  SIZES,
  type CaptureRun,
  type ScreenPair,
} from "../capture/publish.ts";

import { commitFiles, git, initRepository } from "./support/git-fixture.ts";

const run = (commit: string, ...screens: string[]): CaptureRun => ({
  commit,
  screens: screens.map((route) => ({
    route,
    images: {
      mobile: `${route}-mobile.png`,
      desktop: `${route}-desktop.png`,
    },
  })),
});

const images = (mobile: Buffer, desktop = mobile) => ({ mobile, desktop });

const captureCli = fileURLToPath(
  new URL("../artifact/index.ts", import.meta.url),
);

const shotBytes = (label: string, size: string, route: string) =>
  `${label} ${size} ${route}`;

const pngOfSize = (width: number, height: number, content = "") =>
  sharp({
    create: {
      width,
      height,
      channels: 3,
      background: `#${createHash("sha256").update(content).digest("hex").slice(0, 6)}`,
    },
  })
    .png()
    .toBuffer();

const shortPhone = { width: 390, height: 600 };

const sizedShot = (label: string, route: string, size = shortPhone) =>
  pngOfSize(size.width * 2, size.height * 2, shotBytes(label, "sized", route));

async function publishRuns(
  cwd: string,
  commits: { before: string; after: string },
  routes: string[],
  sizedRoute: string,
  size = shortPhone,
  tamper?: (out: string) => void,
) {
  const out = join(cwd, "out");
  const bin = join(cwd, "bin");
  mkdirSync(out);
  mkdirSync(bin);
  for (const [label, commit] of Object.entries(commits)) {
    const screens = await Promise.all(
      routes.map(async (route, index) => {
        const images = {
          mobile: `${index}-mobile-${label}.png`,
          desktop: `${index}-desktop-${label}.png`,
        };
        for (const [size, file] of Object.entries(images)) {
          const dimensions = SIZES[size as keyof typeof SIZES];
          writeFileSync(
            join(out, file),
            await pngOfSize(
              dimensions.width,
              dimensions.height,
              shotBytes(label, size, route),
            ),
          );
        }
        return { route, images };
      }),
    );
    const image = `sized-${label}.png`;
    writeFileSync(join(out, image), await sizedShot(label, sizedRoute, size));
    writeFileSync(
      join(out, `${label}.json`),
      JSON.stringify({
        commit,
        screens: [...screens, { route: sizedRoute, size, image }],
      }),
    );
  }
  tamper?.(out);
  const request = join(cwd, "request");
  writeFileSync(
    `${request}.pull`,
    JSON.stringify({
      state: "open",
      title: 'fix(nav): keep <menu> & "tabs"',
      head: { sha: commits.after, repo: { full_name: "andrewck24/volleybro" } },
      base: {
        sha: commits.before,
        ref: "main",
        repo: { full_name: "andrewck24/volleybro" },
      },
    }),
  );
  writeFileSync(
    join(bin, "gh"),
    `#!/bin/sh
case "$*" in
  *PUT*) echo "$*" > "${request}.args"; cat > "${request}.body"; node -e 'const p=JSON.parse(require("fs").readFileSync(process.argv[1])); console.log(JSON.stringify({...p,number:7,name:"Visual Diff"}))' "${request}.body" ;;
  *artifacts/7*) node -e 'const p=JSON.parse(require("fs").readFileSync(process.argv[1])); console.log(JSON.stringify({artifact:{...p,number:7,name:"Visual Diff"}}))' "${request}.body" ;;
  *) cat "${request}.pull" ;;
esac
`,
  );
  chmodSync(join(bin, "gh"), 0o755);
  const { status, stderr } = spawnSync(
    process.execPath,
    [captureCli, "visual-diff", "publish", "5", `--out=${out}`],
    {
      cwd,
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${bin}${delimiter}${process.env.PATH}`,
      },
    },
  );
  return { status, stderr, request };
}

const publishable = {
  before: run("base", "/home", "/team/1"),
  after: run("head", "/home", "/team/1"),
  localHead: "head",
  pull: { state: "open", headSha: "head" },
};

test("publishing accepts a newer origin/main commit, refuses the PR head as before and sends URL and state screens as Visual Diff", async () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "capture-publish-"));
  initRepository(repo.path);
  const base = await commitFiles(repo.path, { page: "base" }, "base");
  const head = await commitFiles(repo.path, { page: "PR" }, "PR");
  git(repo.path, "switch", "-q", "--detach", base);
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

  git(repo.path, "switch", "-q", "--detach", head);
  const routes = ["/home", "/team/1 (connection lost)"];
  const { status, stderr, request } = await publishRuns(
    repo.path,
    { before: main, after: head },
    routes,
    "/home (short phone)",
  );
  assert.equal(status, 0, stderr);
  const args = readFileSync(`${request}.args`, "utf8").trim().split(" ");
  const payload = JSON.parse(readFileSync(`${request}.body`, "utf8")) as {
    body: string;
  };
  assert.ok(
    args.includes("repos/andrewck24/volleybro/pulls/5/artifacts/Visual%20Diff"),
  );
  const title = "fix(nav): keep &lt;menu&gt; &amp; &quot;tabs&quot;";
  assert.ok(payload.body.includes(`<title>${title}</title>`));
  assert.ok(payload.body.includes(`<h1>${title}</h1>`));
  for (const route of routes) {
    assert.ok(payload.body.includes(`<h2>${route}</h2>`));
    for (const label of ["before", "after"]) {
      for (const size of Object.keys(SIZES)) {
        const dimensions = SIZES[size as keyof typeof SIZES];
        const bytes = await pngOfSize(
          dimensions.width,
          dimensions.height,
          shotBytes(label, size, route),
        );
        const tag = payload.body
          .split(bytes.toString("base64"))[1]
          ?.split(">")[0];
        const side = label === "before" ? "Before" : "After";
        assert.ok(tag?.includes(`alt="${side}, ${size}: ${route}"`));
      }
    }
  }
  for (const label of ["before", "after"]) {
    const bytes = await sizedShot(label, "/home (short phone)");
    assert.ok(payload.body.includes(bytes.toString("base64")));
  }
  assert.ok(payload.body.includes('alt="After, 390×600: /home (short phone)"'));
});

for (const size of [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
]) {
  const dimensions = `${size.width}×${size.height}`;
  test(`capture --publish refuses a ${dimensions} size/image entry`, async () => {
    using repo = mkdtempDisposableSync(join(tmpdir(), "capture-publish-"));
    initRepository(repo.path);
    const before = await commitFiles(repo.path, { page: "base" }, "base");
    git(repo.path, "update-ref", "refs/remotes/origin/main", before);
    const after = await commitFiles(repo.path, { page: "PR" }, "PR");
    const { status, stderr, request } = await publishRuns(
      repo.path,
      { before, after },
      ["/home"],
      "/home (dark)",
      size,
    );

    assert.equal(status, 1, stderr);
    assert.ok(stderr.includes("screen /home (dark):"));
    assert.ok(stderr.includes(dimensions));
    assert.ok(stderr.includes("images.{mobile,desktop}"));
    assert.equal(existsSync(`${request}.args`), false);
  });
}

test("capture --publish sends nothing for a damaged or outside retained file", async () => {
  const outside = (out: string, name: string) => {
    const kept = join(out, "..", name);
    renameSync(join(out, name), kept);
    symlinkSync(kept, join(out, name));
  };
  for (const [tamper, error] of [
    [
      (out: string) => writeFileSync(join(out, "0-mobile-after.png"), "x"),
      /invalid after PNG/,
    ],
    [(out: string) => outside(out, "0-mobile-after.png"), /escapes/],
    [(out: string) => outside(out, "after.json"), /escapes/],
    [
      (out: string) => {
        for (const label of ["before", "after"]) {
          const file = join(out, `${label}.json`);
          const run = JSON.parse(readFileSync(file, "utf8"));
          writeFileSync(file, JSON.stringify({ ...run, screens: [] }));
        }
      },
      /Invalid capture run metadata/,
    ],
  ] as const) {
    using repo = mkdtempDisposableSync(join(tmpdir(), "capture-publish-"));
    initRepository(repo.path);
    const before = await commitFiles(repo.path, { page: "base" }, "base");
    git(repo.path, "update-ref", "refs/remotes/origin/main", before);
    const after = await commitFiles(repo.path, { page: "PR" }, "PR");
    const { status, stderr, request } = await publishRuns(
      repo.path,
      { before, after },
      ["/home"],
      "/home (short phone)",
      shortPhone,
      tamper,
    );
    assert.equal(status, 1, stderr);
    assert.match(stderr, error);
    assert.equal(existsSync(`${request}.args`), false);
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

const sized = (commit: string, width: number, height: number): CaptureRun => ({
  commit,
  screens: [{ route: "/home", size: { width, height }, image: "home.png" }],
});

test("publishing is refused when a screen's before and after sizes differ, naming the screen", () => {
  for (const [before, after] of [
    [sized("base", 390, 600), sized("head", 390, 700)],
    [run("base", "/home"), sized("head", 390, 600)],
    [sized("base", 390, 600), run("head", "/home")],
  ] as const) {
    assert.match(
      publishRefusal({ ...publishable, before, after }) ?? "",
      /screen \/home: before is at .*, after at .*: give both the same size/,
    );
  }
});

test("publishing is refused when a screen's size is not in whole pixels", () => {
  for (const width of [0, 390.5, "390" as unknown as number]) {
    assert.match(
      publishRefusal({
        ...publishable,
        before: sized("base", width, 600),
        after: sized("head", width, 600),
      }) ?? "",
      /screen \/home: size\.width and size\.height must be positive integers/,
    );
  }
});

test("publishing is refused when an image is not the shape of its screen's size, naming the screen", async () => {
  const size = { width: 390, height: 600 };
  const fits = await pngOfSize(780, 1200);
  const tall = await pngOfSize(780, 1688);
  const pair = { route: "/home", size, before: fits, after: fits };
  assert.equal(await imageRefusal([pair]), null);
  const damaged = Buffer.from(fits);
  const idat = damaged.indexOf("IDAT");
  damaged.fill(0, idat + 4, idat + 4 + damaged.readUInt32BE(idat - 4));
  assert.match(
    (await imageRefusal([{ ...pair, after: damaged }])) ?? "",
    /invalid after PNG/,
  );
  assert.match(
    (await imageRefusal([{ ...pair, before: fits.subarray(0, 24) }])) ?? "",
    /invalid before PNG/,
  );
  for (const side of ["before", "after"]) {
    assert.match(
      (await imageRefusal([{ ...pair, [side]: tall }])) ?? "",
      new RegExp(`screen /home: the ${side} image is 780×1688 pixels`),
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

const skipBrowser =
  process.env.CAPTURE_TEST_BROWSER !== "1" &&
  "Set CAPTURE_TEST_BROWSER=1 after installing Playwright Chromium and WebKit";

const routes = ["/home", "/team/1"];

type Shoot = (size: { width: number; height: number }) => Promise<Buffer>;

async function standardPairs(shoot: Shoot): Promise<ScreenPair[]> {
  const shot = images(await shoot(SIZES.mobile), await shoot(SIZES.desktop));
  return routes.map((route) => ({ route, before: shot, after: shot }));
}

async function withPages(
  options: BrowserContextOptions,
  check: (page: Page, engine: string) => Promise<void>,
  buildPairs = standardPairs,
) {
  const playwright = await import("@playwright/test");
  for (const engine of ["chromium", "webkit"] as const) {
    const browser = await playwright[engine].launch();
    try {
      const painter = await browser.newPage();
      const pairs = await buildPairs(async (size) => {
        await painter.setViewportSize(size);
        return painter.screenshot();
      });
      const context = await browser.newContext({
        viewport: SIZES.mobile,
        ...options,
      });
      const page = await context.newPage();
      await page.setContent(
        comparisonPage(pairs, { before: "base", after: "head" }, "title"),
      );
      await check(page, engine);
    } finally {
      await browser.close();
    }
  }
}

const radio = (page: Page, group: string, name: string) =>
  page
    .locator(`role=group[name="${group}"]`)
    .locator(`role=radio[name=/^${name}/]`);

const box = async (page: Page, name: string) => {
  const found = await page.locator(`role=img[name="${name}"]`).boundingBox();
  assert.ok(found, `${name} is not shown`);
  return found;
};

const noSidewaysScroll = async (page: Page) =>
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    "the page scrolls sideways",
  );

test(
  "without scripts the switches still choose the view and size for every screen",
  { skip: skipBrowser },
  () =>
    withPages({ javaScriptEnabled: false }, async (page) => {
      assert.ok(await radio(page, "View", "Split").isChecked());
      assert.ok(await radio(page, "Size", "Mobile").isChecked());
      assert.equal(await page.locator("role=slider").count(), 0);
      assert.ok(
        await page.evaluate(() =>
          [...document.images].every((img) => img.naturalWidth > 1),
        ),
      );
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        for (const view of ["Curtain", "Split"]) {
          await radio(page, "View", view).check();
          for (const size of ["Mobile", "Desktop"]) {
            await radio(page, "Size", size).check();
            await noSidewaysScroll(page);
            for (const route of routes) {
              const name = `${size.toLowerCase()}: ${route}`;
              const before = await box(page, `Before, ${name}`);
              const after = await box(page, `After, ${name}`);
              if (view === "Curtain") {
                assert.deepEqual(after, before);
              } else if (width === 1280) {
                assert.equal(after.y, before.y);
                assert.ok(before.x + before.width <= after.x);
              } else {
                assert.equal(after.x, before.x);
                assert.ok(before.y + before.height <= after.y);
              }
            }
            assert.equal(await page.locator("role=img").count(), 4);
          }
        }
      }
    }),
);

test(
  "the divider follows the pointer and the keyboard, and the toolbar stays in view",
  { skip: skipBrowser },
  () =>
    withPages({}, async (page) => {
      const slider = page.locator(
        'role=slider[name="Divider between before and after, mobile: /home"]',
      );
      await radio(page, "View", "Curtain").check();
      const image = await box(page, "After, mobile: /home");
      await page.mouse.move(image.x + image.width / 2, image.y + 200);
      await page.mouse.down();
      await page.mouse.move(image.x + image.width / 4, image.y + 200);
      await page.mouse.up();
      assert.equal(await slider.inputValue(), "25");
      const clip = () =>
        page
          .locator('role=img[name="After, mobile: /home"]')
          .evaluate((img) => getComputedStyle(img).clipPath);
      assert.match(await clip(), /25%/);
      await slider.press("ArrowRight");
      assert.match(await clip(), /26%/);

      await radio(page, "View", "Curtain").focus();
      await page.keyboard.press("ArrowRight");
      assert.equal(
        await radio(page, "View", "Split")
          .locator("..")
          .evaluate((label) => getComputedStyle(label).outlineStyle),
        "solid",
      );
      await page.evaluate(() => window.scrollTo(0, 1e6));
      const toolbar = await page.locator("role=toolbar").boundingBox();
      assert.equal(toolbar?.y, 0);
    }),
);

test(
  "on a touch screen switches are 44px high and scrolled-to content clears the toolbar",
  { skip: skipBrowser },
  () =>
    withPages({ hasTouch: true, isMobile: true }, async (page) => {
      const labels = page.locator("role=toolbar").locator("label");
      assert.equal(await labels.count(), 4);
      for (const label of await labels.all()) {
        const target = await label.boundingBox();
        assert.ok(target && target.width >= 44 && target.height >= 44);
      }
      const toolbar = await page.locator("role=toolbar").boundingBox();
      const padding = await page.evaluate(() =>
        parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop),
      );
      assert.ok(toolbar && padding >= toolbar.height);
    }),
);

test(
  "only a sideways swipe in Curtain moves the divider on a touch screen",
  { skip: skipBrowser },
  () =>
    withPages({ hasTouch: true }, async (page, engine) => {
      if (engine !== "chromium") return;
      await radio(page, "View", "Curtain").check();
      const session = await page.context().newCDPSession(page);
      const image = await box(page, "After, mobile: /home");
      const swipe = async (
        dx: number,
        dy: number,
        x = image.x + image.width * 0.75,
        y = image.y + 500,
      ) => {
        await session.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [{ x, y }],
        });
        for (let step = 1; step <= 10; step += 1) {
          await session.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [{ x: x + (dx * step) / 10, y: y + (dy * step) / 10 }],
          });
        }
        await session.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
      };
      const slider = page.locator("role=slider").first();
      await swipe(-30, -300);
      assert.equal(await slider.inputValue(), "50");
      await page.evaluate(() => window.scrollTo(0, 0));
      await swipe(-image.width / 2, 0);
      assert.equal(await slider.inputValue(), "25");

      await radio(page, "View", "Split").check();
      await page.evaluate(() => window.scrollTo(0, 700));
      const before = await box(page, "Before, mobile: /home");
      await swipe(80, 0, before.x + 100, before.y + before.height + 6);
      assert.equal(
        await page.locator('input[type="range"]').first().inputValue(),
        "25",
      );
    }),
);

test(
  "a screen with its own size keeps its proportions in both views under either Size switch",
  { skip: skipBrowser },
  () =>
    withPages(
      {},
      async (page) => {
        for (const width of [390, 1280]) {
          await page.setViewportSize({ width, height: 844 });
          for (const view of ["Curtain", "Split"]) {
            await radio(page, "View", view).check();
            for (const chosen of ["Mobile", "Desktop"]) {
              await radio(page, "Size", chosen).check();
              await noSidewaysScroll(page);
              const before = await box(page, "Before, 390×600: /home");
              const after = await box(page, "After, 390×600: /home");
              for (const shown of [before, after]) {
                const ratio = shown.height / shown.width;
                assert.ok(Math.abs(ratio - 600 / 390) < 0.01);
                assert.ok(shown.width <= shortPhone.width + 30);
              }
              if (view === "Curtain") assert.deepEqual(after, before);
              else if (width === 1280) assert.equal(after.y, before.y);
              else assert.ok(before.y + before.height <= after.y);
            }
          }
        }
      },
      async (shoot) => {
        const shot = await shoot(shortPhone);
        return [
          { route: "/home", size: shortPhone, before: shot, after: shot },
        ];
      },
    ),
);

test("the page embeds every image once and escapes routes and commits", () => {
  const shot = (mobile: string, desktop: string) =>
    images(Buffer.from(mobile), Buffer.from(desktop));
  const html = comparisonPage(
    [
      {
        route: '/home?tab=<a>&x="y"',
        before: shot("b1", "b2"),
        after: shot("a1", "a2"),
      },
      { route: "/team/1", before: shot("c1", "c2"), after: shot("d1", "d2") },
    ],
    { before: "<base>", after: "<head-sha>" },
    "title",
  );

  const embedded = (bytes: string) =>
    `data:image/png;base64,${Buffer.from(bytes).toString("base64")}"`;
  for (const bytes of ["a1", "a2", "b1", "b2", "c1", "c2", "d1", "d2"]) {
    assert.equal(html.split(embedded(bytes)).length, 2);
  }
  assert.ok(html.includes('alt="Before, mobile: /team/1"'));
  assert.ok(html.includes('alt="After, desktop: /team/1"'));
  assert.ok(
    html.includes(
      'alt="After, mobile: /home?tab=&lt;a&gt;&amp;x=&quot;y&quot;"',
    ),
  );
  assert.ok(!html.includes("<a>"));
  assert.ok(
    html.includes('title="Before &lt;base&gt;, after &lt;head-sha&gt;"'),
  );
  assert.ok(html.includes("Copyright GitHub, Inc."));
  assert.ok(html.includes("The above copyright notice and this permission"));
  assert.ok(!/(src|href)="https?:/.test(html));
});
