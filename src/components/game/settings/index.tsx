"use client";
import { ScoringRow } from "@/components/game/settings/scoring";
import { TargetScoreRow } from "@/components/game/settings/target-score";
import { ItemGroup } from "@/components/ui/item";
import { deriveGameResults } from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import { getSetScores } from "@/lib/features/game/helpers";
import type { ReactNode } from "react";

export const GameSettings = ({
  gameId,
  setIndex,
  onSaved,
}: {
  gameId: string;
  setIndex: number;
  onSaved: () => void;
}) => {
  const { game } = useGame(gameId);
  const set = game?.sets[setIndex];
  if (!game || !set) return null;

  const { home, away } = getSetScores(game, setIndex);
  const result = deriveGameResults(game).sets[setIndex];
  const status = !result
    ? "進行中"
    : result.winner === "home"
      ? "獲勝"
      : "落敗";

  return (
    <>
      <Section
        title="本局"
        summary={`第 ${setIndex + 1} 局 · ${status} ${home}：${away}`}
      >
        <TargetScoreRow gameId={gameId} setIndex={setIndex} onSaved={onSaved} />
      </Section>
      <Section title="整場比賽">
        <ScoringRow game={game} onSaved={onSaved} />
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
