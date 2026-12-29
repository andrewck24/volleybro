import {
  EntryType,
  scoringActionsAt,
  type Rally,
  type ScoringAction,
  type TeamSide,
} from "@/entities/game";
import { gameActions } from "@/lib/features/game/game-slice";
import {
  causesOf,
  playerlessCausesOf,
  rallyOfDraft,
} from "@/lib/features/game/helpers";
import type { SideAction } from "@/lib/features/game/types";
import { RecordEntriesSchema } from "@/interface/validations/game";
import { makeStore } from "@/lib/redux/store";
import { game } from "@test/support/fixtures/editing-game";
import { createRecordedRally } from "@test/support/fixtures/entries";

const OID = "507f1f77bcf86cd799439011";
const ZONE = { back: 1, front: 3 };

const passesSchema = (rally: Rally | null) =>
  RecordEntriesSchema.safeParse([
    {
      ...rally,
      type: EntryType.RALLY,
      id: "e1",
      seq: 0,
      at: "2026-03-01T10:00:00.000Z",
    },
  ]).success;

const draftFor = (choice: ScoringAction, zone?: number) => {
  const store = makeStore();
  if (zone)
    store.dispatch(
      gameActions.setEntryDraftPlayer({ mode: "general", id: OID, zone }),
    );
  store.dispatch(gameActions.setEntryDraftChoice({ mode: "general", choice }));
  return store;
};

const rallyWith = (store: ReturnType<typeof makeStore>, cause: SideAction) => {
  if (store.getState().game.general.entryDraft.cause?.action !== cause.action)
    store.dispatch(gameActions.setEntryDraftCause({ mode: "general", cause }));
  return rallyOfDraft(store.getState().game.general.entryDraft);
};

const recordedByPlayer = (choice: ScoringAction, zone: number) =>
  causesOf(choice).map((cause) => rallyWith(draftFor(choice, zone), cause));

const recordedWithout = (loser: TeamSide) =>
  playerlessCausesOf(loser).map((cause) => {
    const store = makeStore();
    store.dispatch(gameActions.setEntryDraftLoser({ mode: "general", loser }));
    return rallyWith(store, cause);
  });

describe("the rally a finished draft is recorded as", () => {
  it.each(
    (["back", "front"] as const).flatMap((row) =>
      scoringActionsAt(row).map((action) => [row, action] as const),
    ),
  )("passes validation for every cause of a %s-row %s", (row, action) => {
    const rallies = recordedByPlayer(action, ZONE[row]);

    expect(rallies.length).toBeGreaterThan(0);
    expect(rallies).not.toContain(null);
    expect(rallies.filter((rally) => !passesSchema(rally))).toEqual([]);
  });

  it.each(["home", "away"] as const)(
    "passes validation for every cause of a point the %s side loses alone",
    (loser) => {
      const rallies = recordedWithout(loser);

      expect(rallies.length).toBeGreaterThan(0);
      expect(rallies).not.toContain(null);
      expect(rallies.filter((rally) => !passesSchema(rally))).toEqual([]);
    },
  );

  it.each([
    ["nothing chosen", makeStore()],
    ["our action without its player", draftFor("attack-point")],
  ])("is nothing for %s", (_name, store) => {
    expect(rallyOfDraft(store.getState().game.general.entryDraft)).toBeNull();
  });
});

describe("the substitution a recorded entry is submitted as", () => {
  it("is not drafted at all until a player is on the way out", () => {
    const store = makeStore();

    store.dispatch(
      gameActions.setEntryDraftSubstitution({ mode: "general", playerId: OID }),
    );

    expect(
      store.getState().game.general.entryDraft.substitution,
    ).toBeUndefined();
  });
});

describe("the draft of a stored rally opened for editing", () => {
  const editing = (rally: Rally, starting: string[]) => {
    const store = makeStore();
    const [firstSet] = game.sets;
    const { home } = firstSet!.startingLineups;
    const view = {
      ...game,
      sets: [
        {
          ...firstSet!,
          startingLineups: {
            home: {
              ...home,
              starting: starting.map((gamePlayerId) => ({ gamePlayerId })),
            },
          },
          entries: [createRecordedRally(rally)],
        },
      ],
    } as never;
    store.dispatch(gameActions.initialize({ game: view, setIndex: 0 }));
    store.dispatch(
      gameActions.setEditingEntryStatus({ game: view, entryIndex: 0 }),
    );
    return store.getState().game.editing;
  };
  const LINEUPS = {
    "in the back row": [OID, "b", "c", "d", "e", "f"],
    "in the front row": ["a", "b", OID, "d", "e", "f"],
    "no longer on court": ["a", "b", "c", "d", "e", "f"],
  };

  const OURS: Rally[] = [
    { home: { action: "serve-point", gamePlayerId: OID } },
    { home: { action: "block-point", gamePlayerId: OID } },
    { home: { action: "attack-point", gamePlayerId: OID } },
    { home: { action: "serve-fault", gamePlayerId: OID } },
    { home: { action: "block-fault", gamePlayerId: OID } },
    { home: { action: "attack-fault", gamePlayerId: OID } },
    { home: { action: "reception-fault", gamePlayerId: OID } },
    { home: { action: "defense-fault", gamePlayerId: OID } },
    { home: { action: "setting-fault", gamePlayerId: OID } },
  ];

  describe.each(Object.entries(LINEUPS))(
    "with its player %s",
    (_name, starting) => {
      it.each(OURS.map((rally) => [rally.home!.action, rally] as const))(
        "always offers the stored %s",
        (action, rally) => {
          const { player, choice } = editing(rally, starting).entryDraft;

          expect(choice).toBe(action);
          expect(scoringActionsAt(player!.row!)).toContain(action);
        },
      );
    },
  );

  it.each([
    ["in the front row", "front"],
    ["in the back row", "back"],
    ["no longer on court", "front"],
  ] as const)(
    "offers the moves of a player %s from the %s row",
    (where, row) => {
      const { player } = editing(
        { home: { action: "attack-point", gamePlayerId: OID } },
        LINEUPS[where],
      ).entryDraft;

      expect(player).toEqual({ id: OID, row });
    },
  );

  it("opens our rotation fault on the second step with it chosen", () => {
    const { status, entryDraft } = editing(
      { home: { action: "rotation-fault" } },
      LINEUPS["in the back row"],
    );

    expect(status.panel).toBe("away");
    expect(entryDraft).toMatchObject({
      player: null,
      loser: "home",
      choice: null,
      cause: { side: "home", action: "rotation-fault" },
    });
  });

  it.each<[string, Rally]>([
    [
      "with both sides",
      {
        home: { action: "block-fault", gamePlayerId: OID },
        away: { action: "attack-point" },
      },
    ],
    [
      "of our fault alone",
      { home: { action: "setting-fault", gamePlayerId: OID } },
    ],
    ["of an opponent's fault", { away: { action: "attack-fault" } }],
    ["of our rotation fault", { home: { action: "rotation-fault" } }],
    ["of a penalty of ours", { home: { action: "penalty" } }],
  ])("submits a rally %s unchanged", (_name, rally) => {
    const { entryDraft } = editing(rally, LINEUPS["in the front row"]);

    expect(rallyOfDraft(entryDraft)).toEqual(rally);
  });
});
