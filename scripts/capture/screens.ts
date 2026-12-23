import { join } from "node:path";

import type { Page } from "@playwright/test";

import { SIZES, type CaptureRun, type SizeName } from "./publish.ts";

export async function captureScreens({
  page,
  base,
  screens,
  outDir,
  label,
}: {
  page: Page;
  base: string;
  screens: string[];
  outDir: string;
  label: string;
}): Promise<CaptureRun["screens"]> {
  const captured: CaptureRun["screens"] = [];
  for (const [index, screen] of screens.entries()) {
    const slug = screen
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase();
    const number = String(index + 1).padStart(2, "0");
    const images = {} as Record<SizeName, string>;
    for (const size of Object.keys(SIZES) as SizeName[]) {
      await page.setViewportSize(SIZES[size]);
      await page.goto(base + screen, { waitUntil: "networkidle" });
      const landed = new URL(page.url()).pathname;
      if (landed !== screen.split("?")[0]) {
        throw new Error(`${screen} redirected to ${landed} at ${size} size`);
      }
      await page.evaluate(() => document.fonts.ready);
      images[size] = `${number}-${slug}-${size}-${label}.png`;
      const path = join(outDir, images[size]);
      await page.screenshot({ path, animations: "disabled" });
      console.log(path);
    }
    captured.push({ route: screen, images });
  }
  return captured;
}
