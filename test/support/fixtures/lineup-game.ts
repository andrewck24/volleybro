import type { Entry, SetLineup } from "@/entities/game";
import { Position } from "@/entities/player";
import { createGame } from "./entities";
import { createRecordedRally, createRecordedSubstitution } from "./entries";
import { rallyWonBy } from "./rallies";

type Slot = Partial<SetLineup["starting"][number]>;

const roster = [
  ...["p1", "p2", "p3", "p4", "p5", "p6"].map((id, i) => ({
    id,
    name: id,
    number: i + 1,
  })),
  { id: "l1", name: "l1", number: 10 },
  { id: "s1", name: "s1", number: 11 },
  { id: "s2", name: "s2", number: 12 },
];

const defaultPositions = [
  Position.MB,
  Position.OH,
  Position.OP,
  Position.S,
  Position.MB,
  Position.OH,
];

export const homeRally = (win: boolean, seq: number) =>
  createRecordedRally({
    id: `e${seq}`,
    seq,
    ...rallyWonBy(win ? "home" : "away"),
  });

export type Swap = [seq: number, into: string, out: string];

const withSwaps = (rallies: Entry[], swaps: Swap[]): Entry[] =>
  [
    ...rallies.filter(({ seq }) => swaps.every(([at]) => at !== seq)),
    ...swaps.map(([seq, into, out]) =>
      createRecordedSubstitution({
        id: `e${seq}`,
        seq,
        players: { in: into, out },
      }),
    ),
  ].sort((a, b) => a.seq - b.seq);

export const createLineupGame = ({
  starting = {},
  liberos = [{ gamePlayerId: "l1", position: Position.L }],
  entries = [],
  swaps = [],
  liberoReplacePosition = Position.NONE,
  liberoReplaceMode = liberoReplacePosition === Position.NONE ? 0 : 1,
  serve = "home",
  numberless = [],
}: {
  starting?: Record<number, Slot>;
  liberos?: Slot[];
  entries?: ReturnType<typeof homeRally>[];
  swaps?: Swap[];
  liberoReplacePosition?:
    | Position.NONE
    | Position.OH
    | Position.MB
    | Position.OP;
  liberoReplaceMode?: 0 | 1 | 2;
  serve?: "home" | "away";
  numberless?: string[];
} = {}) => {
  const base = createGame();
  const [firstSet] = base.sets;
  const startingLineups = {
    home: {
      options: { liberoReplaceMode, liberoReplacePosition },
      starting: defaultPositions.map((position, i) => ({
        gamePlayerId: `p${i + 1}`,
        position,
        ...starting[i],
      })) as never,
      liberos: liberos as never,
      substitutes: [{ gamePlayerId: "s1" }, { gamePlayerId: "s2" }] as never,
    },
  };
  return createGame({
    teams: {
      ...base.teams,
      home: {
        ...base.teams.home,
        players: roster.map((player) =>
          numberless.includes(player.id)
            ? { ...player, number: undefined }
            : player,
        ) as never,
      },
    },
    sets: [
      {
        ...firstSet!,
        options: { serve },
        startingLineups,
        entries: withSwaps(entries, swaps),
      },
    ],
  });
};
