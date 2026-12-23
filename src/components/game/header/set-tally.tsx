import { cn } from "@/lib/utils";

type Side = "home" | "away";

const sideLabel: Record<Side, string> = { home: "我方", away: "對手" };
const sideFillClass: Record<Side, string> = {
  home: "bg-primary",
  away: "bg-away",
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
  return (
    <div
      role="img"
      aria-label={
        needed === null
          ? `${sideLabel[side]}已勝 ${won} 局`
          : `${sideLabel[side]}已勝 ${won} 局，${needed} 局獲勝`
      }
      className="flex h-full w-1.5 shrink-0 flex-col items-center justify-center gap-1"
    >
      {Array.from({ length: cells }, (_, i) => {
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
