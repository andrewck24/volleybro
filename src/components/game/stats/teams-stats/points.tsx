import {
  StatsItem,
  TotalStatsItem,
} from "@/components/game/stats/teams-stats/item";
import type { ITeamsStats } from "@/lib/features/game/types";

export const Points = ({ stats }: { stats: ITeamsStats }) => {
  return (
    <section className="flex w-full flex-col gap-2">
      <StatsItem label="ATTACK" source="attack-point" stats={stats} />
      <StatsItem label="BLOCK" source="block-point" stats={stats} />
      <StatsItem label="SERVE" source="serve-point" stats={stats} />
      <StatsItem label="OPPONENT ERROR" source="opponentError" stats={stats} />
      <TotalStatsItem
        label="TOTAL"
        sources={[
          "attack-point",
          "block-point",
          "serve-point",
          "opponentError",
        ]}
        stats={stats}
      />
    </section>
  );
};
