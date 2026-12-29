"use client";
import {
  StatsItem,
  TotalStatsItem,
  type PointSource,
} from "@/components/game/stats/teams-stats/item";
import { entriesOf } from "@/components/landing/demo-entries";
import { useRally } from "@/components/landing/rally";
import { getTeamsStats } from "@/lib/features/game/helpers/queries/team-stats.helper";
import type { GameView, ITeamsStats } from "@/lib/features/game/types";
import { useMemo } from "react";

const SCORING: { label: string; source: PointSource }[] = [
  { label: "攻擊", source: "attack-point" },
  { label: "攔網", source: "block-point" },
  { label: "發球", source: "serve-point" },
  { label: "對方失誤", source: "opponentError" },
];

const ENTRIES = entriesOf("live");

const statsAt = (n: number): ITeamsStats =>
  getTeamsStats(
    { sets: [{ entries: ENTRIES.slice(0, n) }] as GameView["sets"] },
    0,
  );

export const LiveStats = () => {
  const { recordedRallyCount } = useRally();
  const stats = useMemo(
    () => statsAt(Math.max(0, recordedRallyCount)),
    [recordedRallyCount],
  );

  return (
    <div
      inert
      className="w-full [&_[data-stat-bar]]:duration-700 [&_[data-stat-bar]]:ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:[&_[data-stat-bar]]:duration-0 max-lg:[&_[data-stat-figure]]:size-10 max-lg:[&_[data-stat-figure]]:text-2xl max-[23.75rem]:[&_[data-stat-figure]]:size-8 max-[23.75rem]:[&_[data-stat-figure]]:text-xl"
    >
      <section className="flex w-full flex-col gap-1 lg:gap-2">
        {SCORING.map(({ label, source }) => (
          <StatsItem key={source} label={label} source={source} stats={stats} />
        ))}
        <TotalStatsItem
          label="總分"
          sources={SCORING.map(({ source }) => source)}
          stats={stats}
        />
      </section>
    </div>
  );
};
