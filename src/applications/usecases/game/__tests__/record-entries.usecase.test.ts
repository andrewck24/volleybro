import {
  createGame,
  createPlayer,
  createUser,
} from "@test/support/fixtures/entities";
import { ralliesTo, rallyTo } from "@test/support/fixtures/rallies";
import { contentOf } from "@test/support/fixtures/entries";
import {
  createMockAuthenticationService,
  createMockAuthorizationService,
} from "@test/support/doubles/services";
import { createMockGameRepository } from "@test/support/doubles/repositories";
import { RecordEntriesUseCase } from "@/applications/usecases/game/record-entries.usecase";
import { AuthReason, GameReason, NotFoundError } from "@/entities/errors";
import type { Entry, Game } from "@/entities/game";
import { beforeEach, describe, expect, it } from "vitest";

let mockGameRepository: ReturnType<typeof createMockGameRepository>;
let mockAuthService: ReturnType<typeof createMockAuthenticationService>;
let mockAuthzService: ReturnType<typeof createMockAuthorizationService>;

const at = new Date("2026-03-01T10:00:00.000Z");

const submitted = (rally: ReturnType<typeof rallyTo>) => ({
  ...contentOf(rally),
  at,
});

const firstRally = rallyTo(1, 0);
const newRally = submitted(firstRally);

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
        data: [newRally],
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
    const entries = [firstRally];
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
      [{ entry: contentOf(firstRally), at }],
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
    const entries = ralliesTo(25, 20);
    const game = createGame();
    game.sets[0]!.result = null;
    mockGameRepository.findById.mockResolvedValue(game);
    mockGameRepository.upsertEntries.mockResolvedValue(
      writtenTo(game, entries),
    );
    mockGameRepository.completeSet.mockResolvedValue(undefined);

    const result = await useCase().execute({
      params: { gameId: "game-1", setIndex: 0 },
      data: [submitted(rallyTo(25, 20))],
    });

    expect(mockGameRepository.completeSet).toHaveBeenCalled();
    expect(result).toEqual({ entries, setCompletionConfirmed: true });
  });

  it("still returns the persisted entries when completeSet fails, marked unconfirmed", async () => {
    const entries = ralliesTo(25, 20);
    const game = createGame();
    game.sets[0]!.result = null;
    mockGameRepository.findById.mockResolvedValue(game);
    mockGameRepository.upsertEntries.mockResolvedValue(
      writtenTo(game, entries),
    );
    mockGameRepository.completeSet.mockRejectedValue(new Error("db down"));

    const result = await useCase().execute({
      params: { gameId: "game-1", setIndex: 0 },
      data: [submitted(rallyTo(25, 20))],
    });

    expect(result).toEqual({ entries, setCompletionConfirmed: false });
  });

  it("judges the set by the target stored when the entry was written", async () => {
    const readBefore = createGame();
    readBefore.sets[0]!.result = null;
    const entries = ralliesTo(21, 19);
    const readAfter = writtenTo(readBefore, entries);
    readAfter.sets[0]!.targetScore = 21;
    mockGameRepository.findById.mockResolvedValue(readBefore);
    mockGameRepository.upsertEntries.mockResolvedValue(readAfter);

    const result = await useCase().execute({
      params: { gameId: "game-1", setIndex: 0 },
      data: [submitted(rallyTo(21, 19))],
    });

    expect(result).toEqual({ entries, setCompletionConfirmed: true });
  });

  it("says nothing about this set when only another set's result was unsaved", async () => {
    const game = createGame();
    const unsaved = {
      ...game.sets[0]!,
      result: null,
      entries: ralliesTo(25, 20),
    };
    const entries = [firstRally];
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
