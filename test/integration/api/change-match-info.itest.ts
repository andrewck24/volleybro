import { PATCH } from "@/app/api/games/[gameId]/route";
import { MatchDivision, type MatchInfoChange } from "@/entities/game";
import { container } from "@/infrastructure/di/inversify.config";
import { TYPES } from "@/infrastructure/di/types";
import { AuthorizationService } from "@/infrastructure/services/auth/authorization.service";
import { silenceConsoleError } from "@test/support/http/route-request";
import { useFakeAuth } from "../support/auth";
import { storedGame } from "../support/recording";
import { callRoute } from "../support/request";
import { oid, seedGame, type SeededGame } from "../support/seed";

let seeded: SeededGame;
const date = "2026-12-27T00:00:00.000Z";

const save = (body: MatchInfoChange) =>
  callRoute(PATCH, { gameId: seeded.gameId, method: "PATCH", body });

beforeEach(async () => {
  useFakeAuth();
  seeded = await seedGame();
});

it("preserves simultaneous edits to different fields and accepts the later edit to the same field", async () => {
  const responses = await Promise.all([
    save({ homeNickname: "海風排球" }),
    save({ awayName: "山城排球隊" }),
    save({ date }),
    save({ start: "15:00" }),
  ]);
  expect(responses.map((response) => response.status)).toEqual([
    200, 200, 200, 200,
  ]);
  expect(await storedGame(seeded)).toMatchObject({
    teams: {
      home: { name: "Home", nickname: "海風排球" },
      away: { name: "山城排球隊" },
    },
    info: { time: { date, start: "15:00" } },
  });

  expect((await save({ homeNickname: "海風", homeName: "" })).status).toBe(200);
  expect((await storedGame(seeded)).teams.home).toMatchObject({
    name: "",
    nickname: "海風",
  });
});

it("clears the date and group and keeps other match information", async () => {
  expect(
    (
      await save({
        name: "城市盃",
        date,
        start: "15:00",
        division: MatchDivision.MIXED,
      })
    ).status,
  ).toBe(200);
  expect((await save({ date: null, division: null })).status).toBe(200);
  const { info } = await storedGame(seeded);
  expect(info.time?.date).toBeUndefined();
  expect(info.division).toBe(MatchDivision.NONE);
  expect(info).toMatchObject({ name: "城市盃", time: { start: "15:00" } });
});

it("refuses saves from a signed-in user outside the match team", async () => {
  useFakeAuth({ userId: oid() });
  container.rebind(TYPES.AuthorizationService).to(AuthorizationService);
  const consoleSpy = silenceConsoleError();
  try {
    const before = await storedGame(seeded);
    const response = await save({ homeName: "海風排球隊" });
    expect(response.status).toBe(403);
    expect(response.json).toMatchObject({ reason: "NOT_TEAM_MEMBER" });
    expect(await storedGame(seeded)).toEqual(before);
  } finally {
    consoleSpy.mockRestore();
  }
});
