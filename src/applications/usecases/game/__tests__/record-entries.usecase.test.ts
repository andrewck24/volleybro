import {
  createGame,
  createPlayer,
  createUser,
} from "@test/support/fixtures/entities";
import { createRecordedRally } from "@test/support/fixtures/entries";
import {
  createMockAuthenticationService,
  createMockAuthorizationService,
} from "@test/support/doubles/services";
import { createMockGameRepository } from "@test/support/doubles/repositories";
import { RecordEntriesUseCase } from "@/applications/usecases/game/record-entries.usecase";
import { AuthReason, GameReason, NotFoundError } from "@/entities/errors";
import {
  EntryType,
  MoveType,
  type Entry,
  type Game,
  type EntryContent,
} from "@/entities/game";
import { beforeEach, describe, expect, it } from "@jest/globals";

type RallyEntry = Extract<EntryContent, { type: EntryType.RALLY }>;

let mockGameRepository: ReturnType<typeof createMockGameRepository>;
let mockAuthService: ReturnType<typeof createMockAuthenticationService>;
let mockAuthzService: ReturnType<typeof createMockAuthorizationService>;

const at = new Date("2026-03-01T10:00:00.000Z");

const newRally: RallyEntry & { at: Date } = {
  type: EntryType.RALLY,
  id: "entry-1",
  at,
  seq: 1,
  win: true,
  home: { score: 2, type: MoveType.ATTACK, num: 1 },
  away: { score: 0, type: MoveType.RECEPTION, num: 1 },
};

const decidingRally: RallyEntry & { at: Date } = {
  type: EntryType.RALLY,
  id: "entry-25",
  at,
  seq: 24,
  win: true,
  home: { score: 25, type: MoveType.ATTACK, num: 1 },
  away: { score: 20, type: MoveType.RECEPTION, num: 1 },
};

const contentOf = <T extends { at: Date }>({ at: _at, ...content }: T) =>
  content;

const writtenTo = (game: Game, entries: Entry[]): Game => ({
  ...game,
  sets: [{ ...game.sets[0]!, entries }],
});

const useCase = () =>
  new RecordEntriesUseCase(
    mockGameRepository,
    mockAuthService,
    mockAuthzService,
  );

beforeEach(() => {
  mockGameRepository = createMockGameRepository();
  mockAuthService = createMockAuthenticationService();
  mockAuthzService = createMockAuthorizationService();
  mockAuthService.verifySession.mockResolvedValue(createUser());
});

describe("RecordEntriesUseCase", () => {
  it("throws NotFoundError when game not found", async () => {
    mockGameRepository.findById.mockResolvedValue(null);

    await expect(
      useCase().execute({
        params: { gameId: "game-1", setIndex: 0 },
        data: [{} as unknown as RallyEntry & { at: Date }],
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("rejects a queued write addressed to the previous signed-in recorder", async () => {
    mockAuthService.verifySession.mockResolvedValue(
      createUser({ id: "next-recorder" }),
    );
    await expect(
      useCase().execute({
        params: { gameId: "game-1", setIndex: 0 },
        expectedRecorder: "original-recorder",
        data: [newRally],
      }),
    ).rejects.toMatchObject({
      httpStatus: 401,
      reason: AuthReason.INVALID_SESSION,
    });
  });

  it("upserts one or more rallies as entries and returns them without a set completion", async () => {
    const operator = createPlayer({ id: "player-9" });
    mockAuthzService.verifyTeamRole.mockResolvedValue(operator);
    const entries = [createRecordedRally(newRally)];
    const game = createGame({ result: null });
    game.sets[0]!.result = null;
    mockGameRepository.findById.mockResolvedValue(game);
    mockGameRepository.upsertEntries.mockResolvedValue(
      writtenTo(game, entries),
    );

    const result = await useCase().execute({
      params: { gameId: "game-1", setIndex: 0 },
      data: [newRally],
    });

    expect(mockGameRepository.upsertEntries).toHaveBeenCalledWith(
      { gameId: "game-1", setIndex: 0 },
      [{ entry: contentOf(newRally), at }],
      "player-9",
    );
    expect(result).toEqual({ entries });
    expect(result.setCompletionConfirmed).toBeUndefined();
    expect(mockGameRepository.completeSet).not.toHaveBeenCalled();
  });

  it("lets the write decide whether the set exists", async () => {
    mockGameRepository.findById.mockResolvedValue({
      ...createGame(),
      sets: [],
    });
    mockGameRepository.upsertEntries.mockRejectedValue(
      new NotFoundError(GameReason.SET_NOT_FOUND, "Set not found"),
    );

    await expect(
      useCase().execute({
        params: { gameId: "game-1", setIndex: 0 },
        data: [newRally],
      }),
    ).rejects.toMatchObject({ reason: GameReason.SET_NOT_FOUND });
  });

  it("authorizes team membership before revealing set existence", async () => {
    const denied = new Error("not a team member");
    mockGameRepository.findById.mockResolvedValue({
      ...createGame(),
      sets: [],
    });
    mockAuthzService.verifyTeamRole.mockRejectedValue(denied);

    await expect(
      useCase().execute({
        params: { gameId: "game-1", setIndex: 0 },
        data: [newRally],
      }),
    ).rejects.toBe(denied);
    expect(mockGameRepository.upsertEntries).not.toHaveBeenCalled();
  });

  it("reports the set result as confirmed once completeSet succeeds", async () => {
    const entries = [createRecordedRally(decidingRally)];
    const game = createGame();
    game.sets[0]!.result = null;
    mockGameRepository.findById.mockResolvedValue(game);
    mockGameRepository.upsertEntries.mockResolvedValue(
      writtenTo(game, entries),
    );
    mockGameRepository.completeSet.mockResolvedValue(undefined);

    const result = await useCase().execute({
      params: { gameId: "game-1", setIndex: 0 },
      data: [decidingRally],
    });

    expect(mockGameRepository.completeSet).toHaveBeenCalled();
    expect(result).toEqual({ entries, setCompletionConfirmed: true });
  });

  it("still returns the persisted entries when completeSet fails, marked unconfirmed", async () => {
    const entries = [createRecordedRally(decidingRally)];
    const game = createGame();
    game.sets[0]!.result = null;
    mockGameRepository.findById.mockResolvedValue(game);
    mockGameRepository.upsertEntries.mockResolvedValue(
      writtenTo(game, entries),
    );
    mockGameRepository.completeSet.mockRejectedValue(new Error("db down"));

    const result = await useCase().execute({
      params: { gameId: "game-1", setIndex: 0 },
      data: [decidingRally],
    });

    expect(result).toEqual({ entries, setCompletionConfirmed: false });
  });

  it("judges the set by the target stored when the entry was written", async () => {
    const readBefore = createGame();
    readBefore.sets[0]!.result = null;
    const rally = {
      ...decidingRally,
      home: { ...decidingRally.home, score: 21 },
      away: { ...decidingRally.away, score: 19 },
    };
    const entries = [createRecordedRally(rally)];
    const readAfter = writtenTo(readBefore, entries);
    readAfter.sets[0]!.targetScore = 21;
    mockGameRepository.findById.mockResolvedValue(readBefore);
    mockGameRepository.upsertEntries.mockResolvedValue(readAfter);

    const result = await useCase().execute({
      params: { gameId: "game-1", setIndex: 0 },
      data: [rally],
    });

    expect(result).toEqual({ entries, setCompletionConfirmed: true });
  });

  it("says nothing about this set when only another set's result was unsaved", async () => {
    const game = createGame();
    const unsaved = {
      ...game.sets[0]!,
      result: null,
      entries: [createRecordedRally(decidingRally)],
    };
    const entries = [createRecordedRally(newRally)];
    const current = { ...game.sets[0]!, result: null, entries };
    mockGameRepository.findById.mockResolvedValue(game);
    mockGameRepository.upsertEntries.mockResolvedValue({
      ...game,
      sets: [unsaved, current],
    });

    const result = await useCase().execute({
      params: { gameId: "game-1", setIndex: 1 },
      data: [newRally],
    });

    expect(result).toEqual({ entries });
  });
});
