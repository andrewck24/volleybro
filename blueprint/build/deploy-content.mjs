import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { deployContent } from "./content-deployment.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
if (process.argv.length !== 2)
  throw new Error("Content deployment accepts no argument overrides.");

async function run(step, command, args, capture = false) {
  const child = spawn(command, args, {
    cwd: root,
    env: process.env,
    stdio: ["ignore", capture ? "pipe" : "inherit", "inherit"],
  });
  let output = "";
  child.stdout?.setEncoding("utf8").on("data", (chunk) => {
    output += chunk;
  });
  const code = await new Promise((resolve) => {
    child.once("error", () => resolve(null));
    child.once("close", resolve);
  });
  if (code !== 0)
    throw new Error(
      `Content deployment stopped (exit ${code ?? "unavailable"}). ${step}`,
    );
  return output;
}

const configUrl = new URL("../wrangler.jsonc", import.meta.url);
const { config, error } = ts.parseConfigFileTextToJson(
  "wrangler.jsonc",
  await readFile(configUrl, "utf8"),
);
if (error || !config)
  throw new Error("Cannot read the Blueprint Wrangler configuration.");

await deployContent({ run, env: process.env, config });
