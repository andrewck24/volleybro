import { cn } from "@/lib/utils";

type Side = "home" | "away";

const sideLabel: Record<Side, string> = { home: "我方", away: "對手" };
const sideFillClass: Record<Side, string> = {
  home: "bg-primary",
  away: "bg-away",
};
const MAX_CELLS = 4;
const sideCountClass: Record<Side, string> = {
  home: "bg-primary text-primary-foreground",
  away: "bg-away text-away-foreground",
};
const sideRingClass: Record<Side, string> = {
  home: "ring-primary/50",
  away: "ring-away/50",
};

export const SetTally = ({
  won,
  needed,
  side,
}: {
  won: number;
  needed: number | null;
  side: Side;
}) => {
  const cells = needed ?? won;
  const isCounted = needed === null && won > MAX_CELLS;
  return (
    <div
      role="img"
      aria-label={
        needed === null
          ? `${sideLabel[side]}已勝 ${won} 局`
          : `${sideLabel[side]}已勝 ${won} 局，${needed} 局獲勝`
      }
      className={cn(
        "flex h-full shrink-0 flex-col items-center justify-center gap-1",
        isCounted ? "w-4" : "w-1.5",
      )}
    >
      {isCounted && (
        <span
          data-testid="set-tally-count"
          className={cn(
            "flex h-7 w-4 items-center justify-center rounded-[2px] text-xs font-bold",
            sideCountClass[side],
          )}
        >
          {won}
        </span>
      )}
      {Array.from({ length: isCounted ? 0 : cells }, (_, i) => {
        const filled = i >= cells - won;
        return (
          <span
            key={i}
            data-testid="set-tally-cell"
            data-filled={filled}
            className={cn(
              "h-3.5 w-1.5 rounded-[2px]",
              filled ? sideFillClass[side] : cn("ring-1", sideRingClass[side]),
            )}
          />
        );
      })}
    </div>
  );
};
