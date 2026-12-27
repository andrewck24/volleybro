import type { NewSetConfirmation } from "@/entities/result-command";
import type {
  EntryWrite,
  Game,
  GameSummary,
  MatchInfoChange,
  RequestedScoring,
  Set,
} from "@/entities/game";
import type {
  MatchResultCommand,
  SetResultCommand,
} from "@/entities/result-command";
import type { Lineup } from "@/entities/team";

export interface EntryRef {
  gameId: string;
  setIndex: number;
}

export interface SettingChange<Value, Expected = Value | null> {
  expected: Expected;
  requested: Value;
}

export type ScoringChange = SettingChange<
  RequestedScoring,
  Omit<RequestedScoring, "targetScore"> & { targetScore: number | null }
>;

export type AddSetOptions = {
  clearTeamLineup?: boolean;
  confirmed?: NewSetConfirmation;
};

export interface IGameRepository {
  findById(id: string): Promise<Game | null>;
  create(data: Omit<Game, "id">): Promise<Game>;
  addSet(ref: EntryRef, set: Set, options?: AddSetOptions): Promise<Game>;
  updateSet(
    ref: EntryRef,
    changes: { options: Set["options"]; lineup?: Lineup },
  ): Promise<Game>;
  upsertEntries(
    ref: EntryRef,
    writes: EntryWrite[],
    operator: string,
  ): Promise<Game>;
  completeSet(ref: EntryRef): Promise<void>;
  changeTargetScore(
    ref: EntryRef,
    change: SettingChange<number>,
  ): Promise<Game>;
  changeMatchInfo(
    gameId: string,
    teamId: string,
    change: MatchInfoChange,
  ): Promise<Game>;
  changeScoring(gameId: string, change: ScoringChange): Promise<Game>;
  changeSetResult(ref: EntryRef, command: SetResultCommand): Promise<Game>;
  changeMatchResult(gameId: string, command: MatchResultCommand): Promise<Game>;
  findGameSummaries(
    teamId: string,
    options?: { lastId?: string; limit?: number },
  ): Promise<{ data: GameSummary[]; hasMore: boolean; lastId: string }>;
}
