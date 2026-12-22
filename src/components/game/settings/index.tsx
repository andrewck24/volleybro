"use client";
import { ScoringRow } from "@/components/game/settings/scoring";
import { TargetScoreRow } from "@/components/game/settings/target-score";
import { ItemGroup } from "@/components/ui/item";
import { isSetFinished } from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import { getSetScores } from "@/lib/features/game/helpers";
import type { ReactNode } from "react";

export const GameSettings = ({
  gameId,
  setIndex,
  onSavedChange,
}: {
  gameId: string;
  setIndex: number;
  onSavedChange: (isSaved: boolean) => void;
}) => {
  const { game } = useGame(gameId);
  const set = game?.sets[setIndex];
  if (!game || !set) return null;

  const { home, away } = getSetScores(game, setIndex);
  const status = !isSetFinished(set) ? "進行中" : home > away ? "獲勝" : "落敗";

  return (
    <>
      <Section
        title="本局"
        summary={`第 ${setIndex + 1} 局 · ${status} ${home}：${away}`}
      >
        <TargetScoreRow
          gameId={gameId}
          setIndex={setIndex}
          onSavedChange={onSavedChange}
        />
      </Section>
      <Section title="整場比賽">
        <ScoringRow game={game} onSavedChange={onSavedChange} />
      </Section>
    </>
  );
};

const Section = ({
  title,
  summary,
  children,
}: {
  title: string;
  summary?: string;
  children: ReactNode;
}) => (
  <section className="flex flex-col gap-2">
    <div className="flex items-baseline justify-between gap-2">
      <h3 className="text-lg font-semibold">{title}</h3>
      <span className="text-subheadline text-muted-foreground">{summary}</span>
    </div>
    <ItemGroup>{children}</ItemGroup>
  </section>
);
