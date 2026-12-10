import { existsSync, readFileSync } from "node:fs";

function pngSize(png: Buffer): { width: number; height: number } {
  if (png.length < 24 || png.toString("latin1", 1, 4) !== "PNG") {
    throw new Error("not a PNG image");
  }
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

export function assertPairSizes(
  pairs: { name: string; before: Buffer; after: Buffer }[],
): void {
  const mismatches = pairs.flatMap(({ name, before, after }) => {
    const a = pngSize(before);
    const b = pngSize(after);
    return a.width === b.width && a.height === b.height
      ? []
      : [
          `${name}: ${a.width}x${a.height} before, ${b.width}x${b.height} after`,
        ];
  });
  if (mismatches.length > 0) {
    throw new Error(
      `Before/After images differ in pixel size:\n  ${mismatches.join("\n  ")}`,
    );
  }
}

type LineupSlot = { id: string | null };
export type GameForCheck = {
  sets?: { lineups?: { home?: { starting?: LineupSlot[] } } }[];
};

export function assertSixPlayerLineup(
  game: GameForCheck,
  setIndex: number,
): void {
  const starting = game.sets?.[setIndex]?.lineups?.home?.starting;
  if (!starting) throw new Error(`Game has no set ${setIndex} lineup`);
  const players = starting.filter((slot) => slot.id != null).length;
  if (players !== 6) {
    throw new Error(
      `Set ${setIndex} has ${players} starting players, expected 6`,
    );
  }
}

export function readGuardLog(file: string) {
  const events = existsSync(file)
    ? readFileSync(file, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as { kind: string; name?: string })
    : [];
  const count = (kind: string) => events.filter((e) => e.kind === kind).length;
  return {
    isPatched: count("guard-patched") > 0,
    reads: events.filter(
      (e) =>
        e.kind === "mongo-read" && ["find", "aggregate"].includes(e.name ?? ""),
    ).length,
    rejected: count("mongo-rejected"),
    refreshed: count("mongo-refresh"),
    nonGet: count("http-non-get"),
  };
}
