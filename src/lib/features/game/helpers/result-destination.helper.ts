import type { ResultChange } from "@/lib/features/game/helpers/game-settings.helper";

export type ResultPage = "overview" | "recording";

export type ResultDestination = "recording" | "interval" | "stay";

export const resultDestination = (
  change: Pick<ResultChange, "opened" | "ended"> | null,
  { setIndex, page }: { setIndex: number; page: ResultPage },
): ResultDestination => {
  if (change?.opened.includes(setIndex)) return "recording";
  if (page === "recording" && change?.ended.includes(setIndex))
    return "interval";
  return "stay";
};
