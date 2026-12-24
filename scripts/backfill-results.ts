#!/usr/bin/env node
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import mongoose from "mongoose";

const SOURCE_ROOT = new URL("../src/", import.meta.url);

const asSourceFile = (url: URL) =>
  [`${url.href}.ts`, `${url.href}/index.ts`].find((candidate) =>
    existsSync(fileURLToPath(candidate)),
  );

registerHooks({
  resolve(specifier, context, nextResolve) {
    const isAlias = specifier.startsWith("@/");
    const isSourceRelative =
      specifier.startsWith(".") &&
      context.parentURL?.startsWith(SOURCE_ROOT.href);
    if (!isAlias && !isSourceRelative) return nextResolve(specifier, context);

    const url = isAlias
      ? new URL(specifier.slice("@/".length), SOURCE_ROOT)
      : new URL(specifier, context.parentURL);
    return nextResolve(asSourceFile(url) ?? url.href, context);
  },
});

const moduleUrl = pathToFileURL(
  fileURLToPath(
    new URL("infrastructure/db/backfill/results.mongo.ts", SOURCE_ROOT),
  ),
).href;
const { backfillResults } = await import(moduleUrl);

const uri = process.env.MIGRATION_MONGODB_URI;
if (!uri) {
  console.error(
    "Set MIGRATION_MONGODB_URI to the database to backfill, then run `pnpm backfill:results` (dry run) or `pnpm backfill:results --write`.",
  );
  process.exit(1);
}

const isWrite = process.argv.includes("--write");
await mongoose.connect(uri);
try {
  const { db } = mongoose.connection;
  const report = await backfillResults(db!.collection("games"), { isWrite });
  console.log(`Database: ${db!.databaseName}`);
  console.log(JSON.stringify(report, null, 2));
  if (!isWrite)
    console.log("Dry run: nothing was written. Add --write to write.");
  if (report.contended.length > 0) process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
