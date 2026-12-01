#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "sharp";
import pngToIco from "png-to-ico";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SYMBOL_SVG = path.join(ROOT, "public/brand/logo-symbol.svg");
const PUBLIC_DIR = path.join(ROOT, "public");
const BACKGROUND = "#10687E";

function extractArm(svg: string, groupId: string) {
  const groupMatch = svg.match(
    new RegExp(`<g[^>]*\\bid="${groupId}"[^>]*>(.*?)</g>`, "s"),
  );
  const group = groupMatch?.[1];
  if (group === undefined)
    throw new Error(
      `could not find <g id="${groupId}"> in public/brand/logo-symbol.svg — the script expects the two-arm group structure (left-arm/right-arm) that file carries`,
    );
  const pathTag = group.match(/<path\b[^>]*>/);
  const d = pathTag?.[0].match(/\bd="([^"]+)"/)?.[1];
  const fill = pathTag?.[0].match(/\bfill="([^"]+)"/)?.[1];
  if (!d || !fill)
    throw new Error(
      `could not read d/fill attributes of the <path> inside <g id="${groupId}"> — found: ${pathTag?.[0] ?? "no <path> tag"}`,
    );
  return { d, fill };
}

function bboxOfPaths(paths: string[]) {
  const xs = [];
  const ys = [];
  for (const d of paths) {
    const nums = d
      .replace(/[MLZ]/gi, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(Number);
    for (let i = 0; i < nums.length; i += 2) {
      xs.push(nums[i]!);
      ys.push(nums[i + 1]!);
    }
  }
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return { minX, minY, width: maxX - minX, height: maxY - minY };
}

const symbolSvg = readFileSync(SYMBOL_SVG, "utf8");
const leftArm = extractArm(symbolSvg, "left-arm");
const rightArm = extractArm(symbolSvg, "right-arm");
const bbox = bboxOfPaths([leftArm.d, rightArm.d]);

function composeSvg(canvas: number, heightFraction: number) {
  const scale = (canvas * heightFraction) / bbox.height;
  const tx = canvas / 2 - scale * (bbox.minX + bbox.width / 2);
  const ty = canvas / 2 - scale * (bbox.minY + bbox.height / 2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas}" height="${canvas}" viewBox="0 0 ${canvas} ${canvas}">
  <rect width="${canvas}" height="${canvas}" fill="${BACKGROUND}"/>
  <g transform="translate(${tx} ${ty}) scale(${scale})">
    <path d="${leftArm.d}" fill="${leftArm.fill}"/>
    <path d="${rightArm.d}" fill="${rightArm.fill}"/>
  </g>
</svg>`;
}

async function renderPng(
  canvas: number,
  heightFraction: number,
  outFile: string,
) {
  const svg = composeSvg(canvas, heightFraction);
  const buffer = await sharp(Buffer.from(svg)).png().toBuffer();
  writeFileSync(path.join(PUBLIC_DIR, outFile), buffer);
  console.log(`generate-icons: wrote ${outFile} (${canvas}x${canvas})`);
  return buffer;
}

const STANDARD_FRACTION = 0.6;
const MASKABLE_FRACTION = 0.45;

const standardSizes = [
  { size: 192, file: "icon-192x192.png" },
  { size: 256, file: "icon-256x256.png" },
  { size: 384, file: "icon-384x384.png" },
  { size: 512, file: "icon-512x512.png" },
  { size: 192, file: "android-chrome-192x192.png" },
  { size: 512, file: "android-chrome-512x512.png" },
  { size: 180, file: "apple-touch-icon.png" },
  { size: 76, file: "apple-touch-icon-76x76.png" },
  { size: 114, file: "apple-touch-icon-114x114.png" },
  { size: 120, file: "apple-touch-icon-120x120.png" },
  { size: 144, file: "apple-touch-icon-144x144.png" },
  { size: 152, file: "apple-touch-icon-152x152.png" },
  { size: 167, file: "apple-touch-icon-167x167.png" },
  { size: 180, file: "apple-touch-icon-180x180.png" },
];

const maskableSizes = [
  { size: 192, file: "maskable-icon-192x192.png" },
  { size: 512, file: "maskable-icon-512x512.png" },
];

async function main() {
  for (const { size, file } of standardSizes) {
    await renderPng(size, STANDARD_FRACTION, file);
  }
  for (const { size, file } of maskableSizes) {
    await renderPng(size, MASKABLE_FRACTION, file);
  }

  const favicon32 = await renderPng(32, STANDARD_FRACTION, "__favicon-32.png");
  const favicon16 = await renderPng(16, STANDARD_FRACTION, "__favicon-16.png");
  const icoBuffer = await pngToIco([favicon32, favicon16]);
  writeFileSync(path.join(PUBLIC_DIR, "favicon.ico"), icoBuffer);
  console.log("generate-icons: wrote favicon.ico (32x32 + 16x16)");
  const fs = await import("node:fs/promises");
  await fs.unlink(path.join(PUBLIC_DIR, "__favicon-32.png"));
  await fs.unlink(path.join(PUBLIC_DIR, "__favicon-16.png"));

  console.log(
    `generate-icons: done, ${standardSizes.length + maskableSizes.length + 1} files written`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
