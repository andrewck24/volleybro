import { getCollection, type CollectionEntry } from "astro:content";
import { structure, type StructuredData } from "fumadocs-core/mdx-plugins";
import {
  loader,
  type MetaData,
  type PageData,
  type StaticSource,
} from "fumadocs-core/source";
import path from "node:path";
type FeaturePage = CollectionEntry<"featurePages">;
type MetaEntry = CollectionEntry<"featureMeta">;
type DesignPage = CollectionEntry<"designMeta">["data"]["pages"][number];
type SourceRaw = FeaturePage | DesignPage;

type SourceConfig = {
  pageData: PageData & { structuredData: StructuredData; _raw: SourceRaw };
  metaData: MetaData;
};

function buildContentSource(
  pages: FeaturePage[],
  metas: MetaEntry[],
  contentRoot: string,
  isStructureEnabled: boolean,
): StaticSource<SourceConfig> {
  const files: StaticSource<SourceConfig>["files"] = [];
  for (const entry of pages) {
    if (!entry.filePath) continue;
    files.push({
      type: "page",
      path: path.relative(contentRoot, entry.filePath).replace(/\\/g, "/"),
      absolutePath: entry.filePath,
      data: {
        ...entry.data,
        _raw: entry,
        structuredData: isStructureEnabled
          ? structure(entry.body ?? "")
          : { headings: [], contents: [] },
      },
    });
  }
  for (const entry of metas) {
    if (!entry.filePath) continue;
    files.push({
      type: "meta",
      path: path.relative(contentRoot, entry.filePath).replace(/\\/g, "/"),
      absolutePath: entry.filePath,
      data: entry.data,
    });
  }
  return { files };
}

function buildDesignSource(pages: DesignPage[]): StaticSource<SourceConfig> {
  const ordered = pages.map((page) => page.slug || "index");
  const files: StaticSource<SourceConfig>["files"] = [
    {
      type: "meta",
      path: "meta.json",
      data: { title: "Design System", pages: ordered },
    },
    ...pages.map((page) => ({
      type: "page" as const,
      path: `${page.slug ? `${page.slug}/` : ""}index.mdx`,
      data: {
        title: page.title,
        description: page.description,
        structuredData: { headings: [], contents: [] },
        _raw: page,
      },
    })),
  ];
  return { files };
}

export async function createBlueprintSources(
  options: {
    isFeatureStructureEnabled?: boolean;
  } = {},
) {
  const [features, featureMetas, designMetas] = await Promise.all([
    getCollection("featurePages"),
    getCollection("featureMeta"),
    getCollection("designMeta"),
  ]);
  const designDocument = (await getCollection("designDocument"))[0];
  if (!designDocument) throw new Error("DESIGN.md is required by Blueprint");

  const featuresRoot = path.resolve("content/features");
  return {
    features: loader({
      baseUrl: "/features",
      source: buildContentSource(
        features,
        featureMetas,
        featuresRoot,
        options.isFeatureStructureEnabled !== false,
      ),
    }),
    designSystem: loader({
      baseUrl: "/design-system",
      source: buildDesignSource(
        designMetas.flatMap((entry) => entry.data.pages),
      ),
    }),
    designPages: designMetas.flatMap((entry) => entry.data.pages),
    designDocument,
  };
}

export type BlueprintSources = Awaited<
  ReturnType<typeof createBlueprintSources>
>;
