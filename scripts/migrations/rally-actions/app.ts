import { build } from "esbuild";
import type { Model } from "mongoose";
import { createRequire } from "node:module";
import path from "node:path";
import { compileFunction } from "node:vm";
import type { MatchWinner, NewMatch, Score, Side } from "./figures.ts";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const ENTRY = `
export * from "@/entities/game";
export { replayLineups } from "@/entities/game/lineups";
export { Game } from "@/infrastructure/db/mongoose/schemas/game";
export { toGame } from "@/infrastructure/db/repositories/game.mapping.mongo";
export { GameRepositoryImpl } from "@/infrastructure/db/repositories/game.repository.mongo";
`;

type Entries = NewMatch["sets"][number]["entries"];
type Set = NewMatch["sets"][number];
type SideStats = { actions: Record<string, number>; opponentError: number };
type Summary = {
  id: string;
  result: MatchWinner;
  teams: Record<Side, { scores: (number | null)[] }>;
};

export type App = {
  Game: Model<unknown>;
  toGame: (raw: unknown) => NewMatch;
  GameRepositoryImpl: new () => {
    findById: (id: string) => Promise<NewMatch | null>;
    findGameSummaries: (
      teamId: string,
      options: { lastId?: string; limit: number },
    ) => Promise<{ data: Summary[]; hasMore: boolean; lastId: string }>;
  };
  isAllowedRally: (rally: Entries[number]) => boolean;
  winnerOf: (rally: Entries[number]) => Side;
  runningScores: (entries: Entries) => Score[];
  isHomeServingAtEntry: (set: Set, entryIndex: number) => boolean;
  lineupAtEntry: (
    set: Set,
    entryIndex: number,
    isServing: boolean,
  ) => { starting: { gamePlayerId: string | null }[] };
  replayLineups: (
    startingLineups: Set["startingLineups"],
    entries: Entries,
  ) => { lineups: Set["startingLineups"] };
  deriveSetStats: (entries: Entries, set: Set) => Record<Side, SideStats>;
  deriveGameResults: (match: NewMatch) => {
    sets: MatchWinner[];
    result: MatchWinner;
  };
};

export async function loadApp(): Promise<App> {
  const { outputFiles } = await build({
    absWorkingDir: ROOT,
    stdin: { contents: ENTRY, resolveDir: ROOT, loader: "ts" },
    bundle: true,
    external: ["mongoose"],
    format: "cjs",
    platform: "node",
    write: false,
  });
  const bundle = { exports: {} };
  compileFunction(outputFiles[0]!.text, ["module", "exports", "require"])(
    bundle,
    bundle.exports,
    createRequire(import.meta.url),
  );
  return bundle.exports as App;
}
