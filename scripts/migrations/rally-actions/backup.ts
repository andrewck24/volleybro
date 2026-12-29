import mongoose from "mongoose";
import { existsSync } from "node:fs";
import { open, readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { Stop } from "./stop.ts";

const { BSON } = mongoose.mongo;
const ORIGINAL_TYPES = { promoteValues: false };

type Backup = { database: string; matches: Buffer[] };

async function assertOutsideRepository(file: string) {
  const folder = await realpath(path.dirname(path.resolve(file)));
  for (let at = folder; ; at = path.dirname(at)) {
    if (existsSync(path.join(at, ".git")))
      throw new Stop(`The backup must be outside a git repository: ${file}`);
    if (at === path.dirname(at)) return;
  }
}

export async function readBackup(file: string): Promise<Backup> {
  const { database, matches } = JSON.parse(await readFile(file, "utf8"));
  return {
    database,
    matches: matches.map((match: object) =>
      Buffer.from(
        BSON.serialize(BSON.EJSON.deserialize(match, { relaxed: false })),
      ),
    ),
  };
}

export async function writeBackup(
  file: string,
  { database, matches }: Backup,
): Promise<void> {
  await assertOutsideRepository(file);
  const lines = matches.map((match) =>
    BSON.EJSON.stringify(BSON.deserialize(match, ORIGINAL_TYPES), {
      relaxed: false,
    }),
  );
  const handle = await open(file, "wx", 0o600);
  try {
    await handle.writeFile(
      `{"database":${JSON.stringify(database)},"matches":[\n${lines.join(",\n")}\n]}\n`,
    );
    await handle.sync();
  } finally {
    await handle.close();
  }

  const written = await readBackup(file);
  const isSame =
    written.matches.length === matches.length &&
    written.matches.every((match, i) => match.equals(matches[i]!));
  if (!isSame)
    throw new Stop(`The backup does not read back as the stored matches`);
}
