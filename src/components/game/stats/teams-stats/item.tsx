import { Figures } from "@/components/custom/stats/figures";
import type { PointAction } from "@/entities/game";
import type { ITeamsStats } from "@/lib/features/game/types";

export type PointSource = PointAction | "opponentError";

const pointsFrom = (stats: ITeamsStats, sources: readonly PointSource[]) => {
  const total = ({ actions, opponentError }: ITeamsStats["home"]) =>
    sources.reduce(
      (sum, source) =>
        sum + (source === "opponentError" ? opponentError : actions[source]),
      0,
    );
  return { left: total(stats.home), right: total(stats.away) };
};

export const StatsItem = ({
  label,
  source,
  stats,
}: {
  label: string;
  source: PointSource;
  stats: ITeamsStats;
}) => <Figures label={label} values={pointsFrom(stats, [source])} />;

export const TotalStatsItem = ({
  label,
  sources,
  stats,
}: {
  label: string;
  sources: readonly PointSource[];
  stats: ITeamsStats;
}) => (
  <Figures
    label={label}
    values={pointsFrom(stats, sources)}
    className="font-bold text-primary-text"
  />
);
