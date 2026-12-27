import type { IPlayerRepository } from "@/applications/repositories/player.repository.interface";
import { PATCH } from "@/app/api/games/[gameId]/route";
import { PlayerRole, PlayerStatus } from "@/entities/player";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";
import { silenceConsoleError } from "@test/support/http/route-request";
import { useFakeAuth } from "../support/auth";
import { storedGame } from "../support/recording";
import { callRoute } from "../support/request";
import { oid, seedGame } from "../support/seed";

it("refuses a save from someone who has left the team", async () => {
  const userId = oid();
  useFakeAuth({ userId, hasRealAuthorization: true });
  const seeded = await seedGame();
  const players = container.get<IPlayerRepository>(TYPES.PlayerRepository);
  const player = await players.create({
    name: "Recorder",
    status: PlayerStatus.JOINED,
    role: PlayerRole.MEMBER,
    teamId: seeded.teamId,
    userId,
  });
  const save = (homeName: string) =>
    callRoute(PATCH, {
      gameId: seeded.gameId,
      method: "PATCH",
      body: { homeName },
    });

  expect((await save("海風排球隊")).status).toBe(200);
  await players.delete(player.id);

  const consoleSpy = silenceConsoleError();
  try {
    const response = await save("已離隊的修改");
    expect(response.status).toBe(403);
    expect(response.json).toMatchObject({ reason: "NOT_TEAM_MEMBER" });
    expect((await storedGame(seeded)).teams.home.name).toBe("海風排球隊");
  } finally {
    consoleSpy.mockRestore();
  }
});
