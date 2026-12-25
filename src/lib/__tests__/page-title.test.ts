import { DocumentTitle } from "@/components/layout/document-title";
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
  source.match(new RegExp(`<${DocumentTitle.name}\\b`, "g"))?.length ?? 0;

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

const METADATA_EXPORTS = ["metadata", "generateMetadata"];

const statementsOf = (source: string) => [
  ...ts.createSourceFile("route.tsx", source, ts.ScriptTarget.Latest, true)
    .statements,
];

const exportedNamesOf = (statement: ts.Statement): ts.Node[] => {
  if (ts.isExportDeclaration(statement))
    return statement.exportClause && ts.isNamedExports(statement.exportClause)
      ? statement.exportClause.elements.map(({ name }) => name)
      : [];
  if (!isExported(statement)) return [];
  if (ts.isVariableStatement(statement))
    return statement.declarationList.declarations.map(({ name }) => name);
  return ts.isFunctionDeclaration(statement) && statement.name
    ? [statement.name]
    : [];
};

const exportsMetadata = (source: string) =>
  statementsOf(source)
    .flatMap(exportedNamesOf)
    .some((name) =>
      METADATA_EXPORTS.some((expected) => isNamed(name, expected)),
    );

const hasMetadataTitle = (source: string) =>
  statementsOf(source)
    .filter(isExported)
    .filter(ts.isVariableStatement)
    .flatMap((statement) => [...statement.declarationList.declarations])
    .some(
      ({ name, initializer }) =>
        isNamed(name, "metadata") &&
        !!initializer &&
        ts.isObjectLiteralExpression(initializer) &&
        initializer.properties.some((property) =>
          isNamed(property.name, "title"),
        ),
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
  it("gives no file under a DocumentTitle layout any metadata export", () => {
    expect(
      routeFiles
        .filter(({ file }) => isSignedIn(file))
        .filter(({ source }) => exportsMetadata(source))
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
    [`/team/${ID}/players/new`, "新增球員 | VolleyBro"],
    [`/team/${ID}/players/${ID}`, "球員資料 | VolleyBro"],
  ])(
    "matches a literal segment before a dynamic one: %s is %s",
    (address, title) => {
      expect(titleOfAddress(address)).toBe(title);
    },
  );

  it.each([`/team/${ID}/nowhere`, "/nowhere"])(
    "titles %s as an address that does not exist",
    (address) => {
      expect(titleOfAddress(address)).toBe("找不到這個頁面 | VolleyBro");
    },
  );
});
