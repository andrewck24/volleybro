"use client";
import { SetOptionsSheet } from "@/components/game/set-options";
import {
  MatchDetailsRows,
  TeamNamesRow,
} from "@/components/game/settings/info-form";
import { MatchResultEditor } from "@/components/game/settings/match-result";
import { FormatRow } from "@/components/game/settings/format";
import { SetResultEditor } from "@/components/game/settings/set-result";
import { SettingRow } from "@/components/game/settings/setting-row";
import { TargetScoreRow } from "@/components/game/settings/target-score";
import { ItemGroup } from "@/components/ui/item";
import {
  deriveGameResults,
  deriveSetsWon,
  isManuallyEnded,
} from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import type { SavedHandler } from "@/hooks/use-reported-save";
import { useSaveMatchInfo } from "@/hooks/use-save-match-info";
import { useLoadSetLineup } from "@/hooks/use-load-set-lineup";
import {
  getSetScores,
  matchStateOf,
  resultLabel,
  WINNER_LABELS,
} from "@/lib/features/game/helpers";
import type { GameView } from "@/lib/features/game/types";
import type { ReactNode } from "react";

export const SetSettings = ({
  gameId,
  setIndex,
  onSaved,
  onLineupTargetSaved,
  showSummary = false,
}: {
  gameId: string;
  setIndex: number;
  onSaved: SavedHandler;
  onLineupTargetSaved: SavedHandler;
  showSummary?: boolean;
}) => {
  const { game } = useGame(gameId);
  const loadSetLineup = useLoadSetLineup(gameId);
  const set = game?.sets[setIndex];
  if (!game || !set) return null;

  const { home, away } = getSetScores(game, setIndex);
  const result = deriveGameResults(game).sets[setIndex] ?? null;

  return (
    <>
      {showSummary && (
        <p className="px-3 text-subheadline text-muted-foreground">
          第 {setIndex + 1} 局 ·{" "}
          {result ? WINNER_LABELS[result.winner] : "進行中"} {home}：{away}
        </p>
      )}
      <ItemGroup>
        <TargetScoreRow gameId={gameId} setIndex={setIndex} onSaved={onSaved} />
        <SettingRow
          label="先發陣容與發球權"
          value={set.options?.serve === "away" ? "對方先發球" : "我方先發球"}
          onOpen={() => loadSetLineup(setIndex)}
        >
          {({ isSaving, setIsSaving }) => (
            <SetOptionsSheet
              gameId={gameId}
              setIndex={setIndex}
              isNewSet={false}
              onTargetSaved={onLineupTargetSaved}
              isSaving={isSaving}
              onSavingChange={setIsSaving}
            />
          )}
        </SettingRow>
        <SettingRow
          label={result ? "本局結果" : "結束本局"}
          value={
            result
              ? `${WINNER_LABELS[result.winner]} ${home}：${away}${isManuallyEnded(result) ? "（手動）" : ""}`
              : "提前結束並選擇勝負"
          }
          isDestructive={!result}
          onSaved={onSaved}
        >
          {({ isSaving, setIsSaving, reportSaved, close }) => (
            <SetResultEditor
              gameId={gameId}
              setIndex={setIndex}
              isSaving={isSaving}
              onSavingChange={setIsSaving}
              onSaved={reportSaved}
              onUnchanged={close}
            />
          )}
        </SettingRow>
      </ItemGroup>
    </>
  );
};

export const MatchSettings = ({
  game,
  onSaved,
}: {
  game: GameView;
  onSaved: SavedHandler;
}) => {
  const saveMatchInfo = useSaveMatchInfo(game.id, () => onSaved(null));
  const match = matchStateOf(game);
  const setsWon = deriveSetsWon(game.sets);

  return (
    <>
      <SettingsSection title="隊伍與名單">
        <ItemGroup>
          <TeamNamesRow teams={game.teams} onSave={saveMatchInfo} />
        </ItemGroup>
      </SettingsSection>
      <SettingsSection title="比賽規則">
        <ItemGroup>
          <FormatRow game={game} onSaved={onSaved} />
        </ItemGroup>
      </SettingsSection>
      <SettingsSection title="比賽資訊 · 選填">
        <ItemGroup>
          <MatchDetailsRows info={game.info} onSave={saveMatchInfo} />
        </ItemGroup>
      </SettingsSection>
      <ItemGroup>
        <SettingRow
          label={match.isOver ? "比賽結果" : "結束比賽"}
          value={
            match.isOver
              ? resultLabel(match.result)
              : setsWon.home === setsWon.away
                ? "選擇勝、敗或和局"
                : `目前${setsWon.home > setsWon.away ? "獲勝" : "落敗"} ${setsWon.home}：${setsWon.away}`
          }
          isDestructive={!match.isOver}
          onSaved={onSaved}
        >
          {({ isSaving, setIsSaving, reportSaved, close }) => (
            <MatchResultEditor
              gameId={game.id}
              isSaving={isSaving}
              onSavingChange={setIsSaving}
              onSaved={reportSaved}
              onUnchanged={close}
            />
          )}
        </SettingRow>
      </ItemGroup>
    </>
  );
};

export const SettingsSection = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <section className="flex flex-col gap-1 pb-3">
    <h3 className="px-3 py-1 text-subheadline font-medium text-muted-foreground">
      {title}
    </h3>
    {children}
  </section>
);
