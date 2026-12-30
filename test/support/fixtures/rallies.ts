import type { Rally } from "@/entities/game";
import { createRecordedRally } from "./entries";

export const SCORER_ID = "64b0000000000000000000a4";

export const rallyWonBy = (
  side: "home" | "away",
  gamePlayerId = SCORER_ID,
): Rally =>
  side === "home"
    ? {
        home: { action: "attack-point", gamePlayerId },
        away: { action: "block-fault" },
      }
    : {
        home: { action: "defense-fault", gamePlayerId },
        away: { action: "attack-point" },
      };

export const rallyTo = (home: number, away: number, id = `e${home + away}`) =>
  createRecordedRally({
    id,
    seq: home + away - 1,
    ...rallyWonBy(home > away ? "home" : "away"),
  });

export const ralliesTo = (home: number, away: number) => {
  const isHomeAhead = home > away;
  const trailing = Math.min(home, away);
  return Array.from({ length: home + away }, (_, seq) =>
    createRecordedRally({
      id: `e${seq + 1}`,
      seq,
      ...rallyWonBy(seq < trailing === isHomeAhead ? "away" : "home"),
    }),
  );
};
