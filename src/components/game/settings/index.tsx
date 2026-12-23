"use client";
import {
  MatchResultEditor,
  matchResultLabel,
} from "@/components/game/settings/match-result";
import { ScoringRow } from "@/components/game/settings/scoring";
import { SetResultEditor } from "@/components/game/settings/set-result";
import { SettingRow } from "@/components/game/settings/setting-row";
import { TargetScoreRow } from "@/components/game/settings/target-score";
import { ItemGroup } from "@/components/ui/item";
import {
  deriveGameResults,
  deriveSetsWon,
  isEndedByHand,
} from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import { getSetScores } from "@/lib/features/game/helpers";
import { matchStateOf } from "@/lib/features/game/helpers/result-command.helper";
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
  const result = deriveGameResults(game).sets[setIndex] ?? null;
  const status = !result
    ? "進行中"
    : result.winner === "home"
      ? "獲勝"
      : "落敗";
  const match = matchStateOf(game);
  const setsWon = deriveSetsWon(game.sets);

  return (
    <>
      <Section
        title="本局"
        summary={`第 ${setIndex + 1} 局 · ${status} ${home}：${away}`}
      >
        <ItemGroup>
          <TargetScoreRow
            gameId={gameId}
            setIndex={setIndex}
            onSaved={onSaved}
          />
        </ItemGroup>
        <ItemGroup>
          <SettingRow
            label={result ? "本局結果" : "結束本局"}
            value={
              result
                ? `${status} ${home}：${away}${isEndedByHand(result) ? "（手動）" : ""}`
                : "提前結束並選擇勝負"
            }
            isDestructive={!result}
          >
            {(controls) => (
              <SetResultEditor
                gameId={gameId}
                setIndex={setIndex}
                controls={controls}
                onSaved={onSaved}
              />
            )}
          </SettingRow>
        </ItemGroup>
      </Section>
      <Section title="整場比賽">
        <ItemGroup>
          <ScoringRow game={game} onSaved={onSaved} />
        </ItemGroup>
        <ItemGroup>
          <SettingRow
            label={match.isOver ? "比賽結果" : "結束比賽"}
            value={
              match.isOver
                ? matchResultLabel(match.result)
                : setsWon.home === setsWon.away
                  ? "選擇勝、敗或和局"
                  : `目前${setsWon.home > setsWon.away ? "獲勝" : "落敗"} ${setsWon.home}：${setsWon.away}`
            }
            isDestructive={!match.isOver}
          >
            {(controls) => (
              <MatchResultEditor
                gameId={gameId}
                controls={controls}
                onSaved={onSaved}
              />
            )}
          </SettingRow>
        </ItemGroup>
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
    {children}
  </section>
);
