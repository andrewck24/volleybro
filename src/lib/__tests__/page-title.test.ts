import { isWindowAddress, titleOfAddress } from "@/lib/page-title";
import { PAGE_TITLES } from "@/lib/page-title-table";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import ts from "typescript";

const APP_DIR = join(process.cwd(), "src/app");
const ID = "507f1f77bcf86cd799439011";

const routeFiles = readdirSync(APP_DIR, { recursive: true, encoding: "utf8" })
  .map((file) => file.split(sep).join("/"))
  .filter((file) => /(^|\/)(page|layout|default|not-found)\.tsx$/.test(file))
  .map((file) => ({
    file,
    source: readFileSync(join(APP_DIR, file), "utf8"),
  }));

const mountCountOf = (source: string) =>
  source.match(/<DocumentTitle\b/g)?.length ?? 0;

const mountingFiles = routeFiles.filter(({ source }) => mountCountOf(source));

const isUnder = (file: string, layout: string) =>
  dirname(layout) === "." || file.startsWith(`${dirname(layout)}/`);

const isSignedIn = (file: string) =>
  mountingFiles.some((layout) => isUnder(file, layout.file));

const isNamed = (name: ts.Node | undefined, expected: string) =>
  !!name && ts.isIdentifier(name) && name.text === expected;

const isExported = (node: ts.Node) =>
  ts.canHaveModifiers(node) &&
  !!ts
    .getModifiers(node)
    ?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword);

const hasTitleKey = (node: ts.Expression | undefined): boolean =>
  !!node &&
  (ts.isSatisfiesExpression(node)
    ? hasTitleKey(node.expression)
    : ts.isObjectLiteralExpression(node) &&
      node.properties.some((property) => isNamed(property.name, "title")));

const hasMetadataTitle = (source: string) =>
  ts
    .createSourceFile("route.tsx", source, ts.ScriptTarget.Latest, true)
    .statements.filter(isExported)
    .some((statement) =>
      ts.isVariableStatement(statement)
        ? statement.declarationList.declarations.some(
            (declaration) =>
              isNamed(declaration.name, "generateMetadata") ||
              (isNamed(declaration.name, "metadata") &&
                hasTitleKey(declaration.initializer)),
          )
        : ts.isFunctionDeclaration(statement) &&
          isNamed(statement.name, "generateMetadata"),
    );

const addressPatternOf = (file: string) =>
  `/${file
    .split("/")
    .slice(0, -1)
    .filter((segment) => !/^@|^\(.*\)$/.test(segment))
    .map((segment) => segment.replace(/^\(\.+\)/, ""))
    .join("/")}`;

const pages = routeFiles.filter(({ file }) => file.endsWith("page.tsx"));

const signedInPages = pages.filter(
  ({ file }) => isSignedIn(file) && !file.includes("[..."),
);

const patternsOf = (files: { file: string }[]) => [
  ...new Set(files.map(({ file }) => addressPatternOf(file))),
];

const sampleOf = (pattern: string) => pattern.replace(/\[[^\]]+\]/g, ID);

describe("title sources", () => {
  it("gives no file under a DocumentTitle layout a metadata title", () => {
    expect(
      routeFiles
        .filter(({ file }) => isSignedIn(file))
        .filter(({ source }) => hasMetadataTitle(source))
        .map(({ file }) => file),
    ).toEqual([]);
  });

  it("gives every public page and the root 404 a metadata title", () => {
    const publicFiles = [
      ...pages.filter(({ file }) => !isSignedIn(file)),
      ...routeFiles.filter(({ file }) => file === "not-found.tsx"),
    ];

    expect(publicFiles.length).toBeGreaterThan(1);
    expect(
      publicFiles
        .filter(({ source }) => !hasMetadataTitle(source))
        .map(({ file }) => file),
    ).toEqual([]);
  });

  it("never renders a title from the root layout", () => {
    const root = routeFiles.find(({ file }) => file === "layout.tsx")!;

    expect(mountCountOf(root.source)).toBe(0);
    expect(hasMetadataTitle(root.source)).toBe(false);
  });

  it("mounts DocumentTitle in layouts only, once above any page", () => {
    expect(mountingFiles).not.toHaveLength(0);
    for (const { file, source } of mountingFiles) {
      expect(file).toMatch(/layout\.tsx$/);
      expect([file, mountCountOf(source)]).toEqual([file, 1]);
      expect([
        file,
        mountingFiles.filter(
          (other) => other.file !== file && isUnder(file, other.file),
        ),
      ]).toEqual([file, []]);
    }
  });

  it("has a table title for every signed-in address and no other", () => {
    expect(patternsOf(signedInPages).sort()).toEqual(
      Object.keys(PAGE_TITLES).sort(),
    );
  });
});

describe("page titles", () => {
  it("treats exactly the intercepted addresses as windows", () => {
    const windows = patternsOf(
      signedInPages.filter(({ file }) => file.includes("/@modal/")),
    );

    expect(windows).not.toHaveLength(0);
    for (const pattern of Object.keys(PAGE_TITLES)) {
      expect([pattern, isWindowAddress(sampleOf(pattern))]).toEqual([
        pattern,
        windows.includes(pattern),
      ]);
    }
  });

  it.each([
    ["/team/new", "建立球隊 | VolleyBro"],
    [`/team/${ID}`, "球隊 | VolleyBro"],
    [`/team/${ID}/players/new`, "新增球員 | VolleyBro"],
    [`/team/${ID}/players/${ID}`, "球員資料 | VolleyBro"],
    [`/team/${ID}/nowhere`, "找不到這個頁面 | VolleyBro"],
    ["/nowhere", "找不到這個頁面 | VolleyBro"],
  ])(
    "prefers a literal segment over a dynamic one: %s is %s",
    (address, title) => {
      expect(titleOfAddress(address)).toBe(title);
    },
  );
});
