import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  interface ProvidedContext {
    mongoUri: string;
  }
}

export default async function globalSetup(project: TestProject) {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    instanceOpts: [
      {
        launchTimeout: 60_000,
        args: ["--setParameter", "enableTestCommands=1"],
      },
    ],
  });
  project.provide("mongoUri", replSet.getUri());

  return async () => {
    await replSet.stop();
  };
}
