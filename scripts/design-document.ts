#!/usr/bin/env node
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fromMarkdown } from "mdast-util-from-markdown";
import postcss from "postcss";
import { parse } from "yaml";
import { format, type FormatOptions } from "oxfmt";

const headings = [
  "Overview",
  "Colors",
  "Typography",
  "Layout",
  "Elevation & Depth",
  "Shapes",
  "Components",
  "Do's and Don'ts",
];
type MarkdownNode = ReturnType<typeof fromMarkdown>["children"][number];

type DesignTokens = {
  name: string;
  colors: Record<string, string>;
  components: Record<string, Record<string, unknown>>;
};
type Typography = { fontFamily: string; fontSize: string; fontWeight: string };

type TextNode = { type: string; value?: string; children?: TextNode[] };
const text = (node: TextNode): string =>
  node.value ?? node.children?.map(text).join("") ?? "";

function parseDesignDocument(source: string) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (match?.[1] === undefined)
    throw new Error("DESIGN.md must start with YAML frontmatter");
  const tokens = parse(match[1]) as DesignTokens;
  const body = source.slice(match[0].length);
  const nodes = fromMarkdown(body).children;
  const titles = nodes
    .filter((n) => n.type === "heading" && n.depth === 2)
    .map(text);
  if (JSON.stringify(titles) !== JSON.stringify(headings))
    throw new Error(
      "DESIGN.md must have the eight canonical sections in order",
    );
  const sections: Record<string, MarkdownNode[]> = {};
  const extensions: Record<string, unknown> = {};
  let section;
  for (const node of nodes) {
    if (node.type === "heading" && node.depth === 2) section = text(node);
    if (section) (sections[section] ??= []).push(node);
    if (node.type === "code" && node.lang === "yaml") {
      const block = parse(node.value) as Record<string, unknown>;
      for (const [key, value] of Object.entries(block)) {
        if (
          !["shadows", "motion", "breakpoints"].includes(key) ||
          key in extensions
        )
          throw new Error(`Invalid or duplicate design extension: ${key}`);
        extensions[key] = value;
      }
    }
  }
  return { tokens, sections, extensions };
}

function checkDesignColors(tokens: DesignTokens, stylesheet: string) {
  const light: Record<string, string> = {};
  const overrides: Record<string, string> = {};
  postcss.parse(stylesheet).walkRules((rule) => {
    const target = rule.selectors.includes(":root")
      ? light
      : rule.selectors.includes(".dark")
        ? overrides
        : undefined;
    if (target)
      rule.walkDecls(/^--/, (decl) => {
        target[decl.prop.slice(2)] = decl.value;
      });
  });
  const dark = { ...light, ...overrides };
  const resolve = (
    values: Record<string, string>,
    key: string,
    seen = new Set<string>(),
  ): string => {
    const value = values[key];
    if (value === undefined || seen.has(key))
      throw new Error(`Invalid CSS token reference: ${key}`);
    seen.add(key);
    const alias = value.match(/^var\(--([\w-]+)\)$/)?.[1];
    return alias ? resolve(values, alias, seen) : value;
  };
  const expected = Object.fromEntries(
    Object.entries(light)
      .filter(([, value]) => /^(hsl\(|var\(--)/.test(value))
      .map(([key]) => [key, resolve(light, key)]),
  );
  for (const [key, value] of Object.entries(overrides))
    if (/^(hsl\(|var\(--)/.test(value))
      expected[`dark-${key}`] = resolve(dark, key);
  const normalize = (value: string) => value.replace(/[\s,]+/g, " ").trim();
  for (const key of new Set([
    ...Object.keys(expected),
    ...Object.keys(tokens.colors),
  ])) {
    const cssColor = expected[key];
    const token = tokens.colors[key];
    if (
      !cssColor ||
      typeof token !== "string" ||
      normalize(cssColor) !== normalize(token)
    )
      throw new Error(`DESIGN.md colors.${key} differs from globals.css`);
  }
}

function resolveRef(tokens: DesignTokens, value: unknown) {
  if (typeof value !== "string") return value;
  const ref = value.match(/^\{(.+)\}$/)?.[1];
  if (!ref) return value;
  const resolved = ref
    .split(".")
    .reduce<unknown>(
      (part, key) => (part as Record<string, unknown> | undefined)?.[key],
      tokens,
    );
  if (resolved === undefined)
    throw new Error(`Unknown design token reference: ${ref}`);
  return resolved;
}

function buildDesignSidecar(
  document: ReturnType<typeof parseDesignDocument>,
  generatedAt: string,
) {
  const { tokens, sections, extensions } = document;
  const declarations: Record<string, string> = {
    backgroundColor: "background",
    textColor: "color",
    rounded: "border-radius",
    padding: "padding",
    height: "height",
    width: "width",
  };
  const components = Object.entries(tokens.components).map(([name, props]) => {
    const kind = name.startsWith("button-")
      ? "button"
      : name === "navigation"
        ? "nav"
        : name;
    const tag =
      kind === "button"
        ? "button"
        : kind === "input"
          ? "input"
          : kind === "nav"
            ? "nav"
            : "div";
    const css = Object.entries(props)
      .flatMap(([key, value]) => {
        const resolved = resolveRef(tokens, value);
        if (key === "typography") {
          const { fontFamily, fontSize, fontWeight } = resolved as Typography;
          return [
            `font-family:${fontFamily}`,
            `font-size:${fontSize}`,
            `font-weight:${fontWeight}`,
          ];
        }
        return declarations[key] ? [`${declarations[key]}:${resolved}`] : [];
      })
      .join(";");
    return {
      name,
      kind,
      refersTo: name,
      description:
        "Static light-theme token specimen; interaction rules and adopted future sizes are documented separately.",
      html:
        tag === "input"
          ? `<input class="ds-${name}" aria-label="Player name" placeholder="Player name" />`
          : `<${tag} class="ds-${name}"${tag === "button" ? ' type="button"' : ""}>${name === "navigation" ? "Team · Record · Stats" : name}</${tag}>`,
      css: `.ds-${name}{${css}}`,
    };
  });
  const list = (title: string) => {
    const nodes = sections["Do's and Don'ts"]!;
    const start = nodes.findIndex(
      (n) => n.type === "heading" && text(n) === title,
    );
    const listNode: TextNode | undefined = nodes[start + 1];
    return listNode?.children?.map(text) ?? [];
  };
  const overviewNodes = sections.Overview!;
  const overview = overviewNodes.filter((n) => n.type === "paragraph");
  const characteristics = overviewNodes.findIndex(
    (n) => text(n) === "Key Characteristics:",
  );
  const colorMeta = Object.fromEntries(
    ["primary", "court", "destructive", "away", "error"].map((name) => {
      const canonical = tokens.colors[name]!;
      const [, hue, saturation] =
        canonical.match(/^hsl\(\s*([\d.]+)[ ,]+([\d.]+)%/) ?? [];
      return [
        name,
        {
          displayName: name,
          canonical,
          tonalRamp: [15, 25, 35, 45, 55, 65, 80, 95].map(
            (lightness) => `hsl(${hue} ${saturation}% ${lightness}%)`,
          ),
        },
      ];
    }),
  );
  return {
    schemaVersion: 2,
    generatedAt,
    title: `Design System: ${tokens.name}`,
    extensions: { colorMeta, ...extensions },
    components,
    narrative: {
      northStar: text(overview[0]!).replace(
        /^Creative North Star: \"|\"$/g,
        "",
      ),
      overview: text(
        overview.find(
          (n) =>
            !text(n).startsWith("Creative North Star:") &&
            text(n) !== "Key Characteristics:",
        )!,
      ),
      keyCharacteristics: (
        overviewNodes[characteristics + 1] as { children: TextNode[] }
      ).children.map(text),
      dos: list("Do"),
      donts: list("Don't"),
    },
  };
}

export async function checkDesignDocument(
  root: string,
  { write = false } = {},
) {
  const document = parseDesignDocument(
    await readFile(path.join(root, "DESIGN.md"), "utf8"),
  );
  checkDesignColors(
    document.tokens,
    await readFile(path.join(root, "src/app/globals.css"), "utf8"),
  );
  const destination = path.join(root, ".impeccable/design.json");
  let existing: { generatedAt?: string } | undefined;
  try {
    existing = JSON.parse(await readFile(destination, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const generatedAt = write ? new Date().toISOString() : existing?.generatedAt;
  if (!generatedAt || !Number.isFinite(Date.parse(generatedAt)))
    throw new Error(
      "Missing or invalid design sidecar; run node scripts/design-document.ts --write",
    );
  const result = buildDesignSidecar(document, generatedAt);
  if (write) {
    await mkdir(path.dirname(destination), { recursive: true });
    const options = JSON.parse(
      await readFile(new URL("../.oxfmtrc.json", import.meta.url), "utf8"),
    ) as FormatOptions;
    const { code, errors } = await format(
      destination,
      JSON.stringify(result),
      options,
    );
    if (errors.length > 0) throw new Error(errors[0]!.message);
    await writeFile(destination, code);
  } else if (JSON.stringify(existing) !== JSON.stringify(result))
    throw new Error(
      "Design sidecar is stale; run node scripts/design-document.ts --write",
    );
  return result;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  await checkDesignDocument(root, { write: process.argv.includes("--write") });
  console.log("Design document tokens and sidecar are consistent");
}
