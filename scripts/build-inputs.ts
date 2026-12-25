export const DEPENDENCY_INPUTS = new Set([
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  ".npmrc",
  ".nvmrc",
  "blueprint/package.json",
]);

export const BLUEPRINT_INPUTS = [
  /^blueprint\//,
  /^DESIGN\.md$/,
  /^\.gitignore$/,
  /^postcss\.config\.ts$/,
  /^test\/support\/gates\.ts$/,
  /^test\/support\/msw\/server\.ts$/,
];

export const BLUEPRINT_PREVIEW_EXCLUDES = [
  /^blueprint\/content\/(features|decisions)\//,
];

export const STORYBOOK_INPUTS = [
  /^\.storybook\//,
  /^src\/stories\//,
  /^src\/components\/(ui|custom|brand|game|layout)\//,
  /^src\/app\/globals\.css$/,
  /^postcss\.config\.ts$/,
  /^next\.config\.ts$/,
  /^tsconfig\.json$/,
  /^\.gitignore$/,
];

export const STORYBOOK_EXCLUDES = [/\/__tests__\//];

export const STORYBOOK_SKIPPED_BRANCHES = new Set([
  "changeset-release/main",
  "changesets-ghcommit-temp/changeset-release/main",
]);

export const APP_BUILD_IGNORES = [
  /^(docs|blueprint|\.changeset|\.github)\//,
  /^[^/]+\.md$/,
];
