import { fromLineupDraft } from "@/lib/features/game/helpers";
import {
  CreateGameSchema,
  CreateSetSchema,
} from "@/interface/validations/game";
import {
  newGameBody,
  newGameFormDefaults,
} from "@/lib/features/game/new-game-form";
import {
  MatchInfoFormSchema,
  SetOptionsFormSchema,
  type LineupListPlayer,
  type SetOptionsFormValues,
} from "@/lib/features/game/types";
import { Position, type Lineup } from "@/entities/team";
import { MatchCategory, MatchDivision, MatchPhase } from "@/entities/game";

const TEAM_ID = "507f1f77bcf86cd799439011";
const PLAYER_ID = "507f1f77bcf86cd799439012";

const roster: LineupListPlayer[] = [
  { id: PLAYER_ID, name: "Player 1", number: 1, list: "starting" },
];

const lineup: Lineup = {
  options: {
    liberoReplaceMode: 0,
    liberoReplacePosition: Position.NONE,
  },
  starting: [{ id: PLAYER_ID, position: Position.OH }],
  liberos: [],
  substitutes: [],
};

const asSent = (body: unknown) => JSON.parse(JSON.stringify(body));

describe("what the new-game form submits", () => {
  it.each([
    ["with nothing typed in", newGameFormDefaults("My Team")],
    [
      "with every optional field filled",
      {
        ...newGameFormDefaults("My Team"),
        name: "Final",
        number: 3,
        phase: MatchPhase.FINAL,
        division: MatchDivision.WOMEN,
        category: MatchCategory.SENIOR,
        teams: {
          home: { name: "My Team", nickname: "我隊" },
          away: { name: "Rivals", nickname: "山城" },
        },
        location: { city: "Taipei", hall: "Arena" },
        time: { date: new Date(), start: "10:00", end: "12:00" },
      },
    ],
  ])("passes the server's schema %s", (_label, info) => {
    expect(MatchInfoFormSchema.safeParse(info).success).toBe(true);

    const body = newGameBody({
      info,
      teamId: TEAM_ID,
      players: roster,
      lineup,
    });

    const sent = asSent(body);
    expect(CreateGameSchema.safeParse(sent).success).toBe(true);
    expect(sent.teams).toMatchObject(info.teams);
  });

  it.each(["", "0", "100", "15.5"])(
    "stops deciding-set points of %o before they are sent",
    (decidingSetTargetScore) => {
      const defaults = newGameFormDefaults("My Team");
      const { error } = MatchInfoFormSchema.safeParse({
        ...defaults,
        format: { ...defaults.format, decidingSetTargetScore },
      });

      expect(error?.issues[0]).toMatchObject({
        path: ["format", "decidingSetTargetScore"],
        message: "請輸入 1 到 99 的整數。",
      });
    },
  );

  it("omits the form-only list field from serialized home players", () => {
    const sentPlayers: Record<string, unknown>[] = asSent(
      newGameBody({
        info: newGameFormDefaults("My Team"),
        teamId: TEAM_ID,
        players: roster,
        lineup,
      }),
    ).teams.home.players;

    expect(sentPlayers.every((player) => !Object.hasOwn(player, "list"))).toBe(
      true,
    );
  });
});

describe("what the set-options form submits", () => {
  it.each([
    ["with both times set", { start: "10:00", end: "" }],
    ["with the times left out entirely", undefined],
  ])("passes the server's schema %s", (_label, time) => {
    const options = { serve: "home", time } as SetOptionsFormValues;
    expect(SetOptionsFormSchema.safeParse(options).success).toBe(true);

    expect(
      CreateSetSchema.safeParse(
        asSent({
          lineup: fromLineupDraft(lineup),
          options,
          targetScore: 25,
        }),
      ).success,
    ).toBe(true);
  });

  it("is blocked by its own resolver when a time is half-filled", () => {
    const options = { serve: "home", time: { start: "10:00" } };

    expect(SetOptionsFormSchema.safeParse(options).success).toBe(false);
  });
});

describe("the form does not accept what the request schema rejects", () => {
  it("requires both team names as strings, as the request schema does", () => {
    const missing = MatchInfoFormSchema.safeParse({
      ...newGameFormDefaults("Home"),
      teams: { home: { name: "Home" }, away: {} },
    });

    expect(missing.success).toBe(false);
  });

  it("accepts a blank opponent name, as the request schema does", () => {
    const blank = MatchInfoFormSchema.safeParse({
      ...newGameFormDefaults("Home"),
      teams: { home: { name: "Home" }, away: { name: "" } },
    });

    expect(blank.success).toBe(true);
  });

  it("rejects a set count the server refuses", () => {
    const defaults = newGameFormDefaults("Home");
    const nonsense = MatchInfoFormSchema.safeParse({
      ...defaults,
      format: { ...defaults.format, maxSets: 2 },
    });

    expect(nonsense.success).toBe(false);
  });
});
