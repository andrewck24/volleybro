"use client";
import { SettingEditor } from "@/components/custom/setting-editor";
import {
  ResultBox,
  UndoButton,
  WinnerChoices,
} from "@/components/game/settings/result-parts";
import {
  ConflictQuestion,
  ResultQuestion,
} from "@/components/game/settings/setting-question";
import { type EditorControls } from "@/components/game/settings/setting-row";
import {
  deriveGameResults,
  deriveSetsWon,
  isManuallyEnded,
  leaderOf,
  type MatchWinner,
  type TeamSide,
  applyMatchResult,
  matchResultExpectation,
  unfinishedSetIndexes,
  type MatchResultExpectation,
  type MatchResultRequest,
} from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import type { ResultRoute } from "@/hooks/use-follow-result";
import { useResultCommand } from "@/hooks/use-result-command";
import {
  describeResultChange,
  getSetScores,
  getTeamNames,
  matchStateOf,
  resultLabel,
  WINNER_LABELS,
  type ResultChange,
} from "@/lib/features/game/helpers";
import { useRef, useState } from "react";

const SIDES = ["home", "away"] as const;
const OUTCOMES = ["home", "draw", "away"] as const;

export const MatchResultEditor = ({
  gameId,
  controls: { isSaving, setIsSaving, close },
  route,
  onSaved,
}: {
  gameId: string;
  controls: EditorControls;
  route?: ResultRoute;
  onSaved: () => void;
}) => {
  const { game, savedGame } = useGame(gameId);
  const submitRef = useRef<HTMLButtonElement>(null);
  const [picked, setPicked] = useState<MatchWinner | null>(null);
  const [setPicks, setSetPicks] = useState<Record<number, TeamSide>>({});
  const [pending, setPending] = useState<{
    requested: MatchResultRequest;
    change: ResultChange;
  } | null>(null);
  const { conflict, send, dismiss } = useResultCommand<
    MatchResultExpectation,
    MatchResultRequest
  >({
    gameId,
    url: `/api/games/${gameId}/result`,
    expectationOf: matchResultExpectation,
    route,
    onSavingChange: setIsSaving,
    onSettled: () => setPending(null),
    onSaved: () => {
      close();
      onSaved();
    },
  });
  if (!game) return null;

  const { result, isOver } = matchStateOf(game);
  const listed = unfinishedSetIndexes(game).map((setIndex) => {
    const scores = getSetScores(game, setIndex);
    const leader = leaderOf(scores);
    return {
      setIndex,
      ...scores,
      winner: setPicks[setIndex] ?? (leader === "draw" ? null : leader),
    };
  });
  const chosenSets = listed.flatMap(({ setIndex, winner }) =>
    winner ? [{ setIndex, winner }] : [],
  );
  const derived = deriveGameResults(game).sets;
  const endedUnsent = unfinishedSetIndexes(savedGame ?? game).flatMap(
    (setIndex) => {
      const winner = derived[setIndex]?.winner;
      return winner ? [{ setIndex, winner }] : [];
    },
  );
  const setsWon = deriveSetsWon(game.sets);
  for (const { winner } of chosenSets) setsWon[winner] += 1;
  const choice =
    picked ?? (isOver && result ? result.winner : leaderOf(setsWon));
  const isPreview = !isOver || choice !== result!.winner || listed.length > 0;
  const isHandMarked = !isPreview && isManuallyEnded(result);
  const isSetMissing = chosenSets.length < listed.length;
  const teams = getTeamNames(game);
  const isUndoable = isManuallyEnded(game.result);
  const undone = isUndoable ? matchStateOf(applyMatchResult(game, null)) : null;
  const reopened = game.sets.flatMap((set, i) =>
    set.result?.endedBy === "match" &&
    !deriveGameResults(applyMatchResult(game, null)).sets[i]
      ? [`第 ${i + 1} 局`]
      : [],
  );

  const request = (requested: MatchResultRequest) =>
    setPending({
      requested,
      change: describeResultChange(
        game,
        applyMatchResult(game, requested),
        "match",
      ),
    });

  const pinChoice = (
    winner: MatchWinner,
    sets: { setIndex: number; winner: TeamSide }[],
  ) => {
    setPicked(winner);
    setSetPicks((picks) => ({
      ...picks,
      ...Object.fromEntries(sets.map((set) => [set.setIndex, set.winner])),
    }));
  };

  const keepOwnChoice = (requested: MatchResultRequest) => {
    if (!requested) return request(null);
    const own = requested.sets;
    const picks: Record<number, TeamSide> = {
      ...setPicks,
      ...Object.fromEntries(
        own.map(({ setIndex, winner }) => [setIndex, winner]),
      ),
    };
    pinChoice(requested.winner, own);
    const added = listed.filter(
      ({ setIndex }) => !own.some((set) => set.setIndex === setIndex),
    );
    const sets = added.flatMap(({ setIndex, winner }) => {
      const chosen = picks[setIndex] ?? winner;
      return chosen ? [{ setIndex, winner: chosen }] : [];
    });
    const unsent = endedUnsent.filter(
      ({ setIndex }) => !own.some((set) => set.setIndex === setIndex),
    );
    if (sets.length === added.length)
      request({ winner: requested.winner, sets: [...own, ...sets, ...unsent] });
  };

  return (
    <SettingEditor
      title={isOver ? "比賽結果" : "結束比賽"}
      description="整場比賽的勝負"
      isValid={!isSetMissing}
      isSaving={isSaving && !pending}
      submitRef={submitRef}
      onSubmit={() =>
        !isPreview
          ? close()
          : request({ winner: choice, sets: [...chosenSets, ...endedUnsent] })
      }
    >
      <div className="flex flex-col gap-4">
        <ResultBox
          label={`局數 ${setsWon.home}：${setsWon.away}${isHandMarked ? "（手動）" : ""}`}
          winner={choice}
          teams={teams}
          isPreview={isPreview}
        />
        <p className="font-semibold">比賽結果</p>
        <WinnerChoices
          label="比賽勝負"
          options={OUTCOMES}
          value={choice}
          onChange={setPicked}
        />
        {listed.map(({ setIndex, home, away, winner }) => (
          <div key={setIndex} className="flex flex-col gap-2">
            <p className="font-semibold">{`第 ${setIndex + 1} 局（目前 ${home}：${away}）`}</p>
            <WinnerChoices
              label={`第 ${setIndex + 1} 局勝負`}
              options={SIDES}
              value={winner}
              onChange={(value) =>
                setSetPicks((picks) => ({ ...picks, [setIndex]: value }))
              }
            />
          </div>
        ))}
        <p className="text-subheadline text-muted-foreground">
          {isSetMissing
            ? "比分相同，請選擇這一局的勝負。"
            : "已記錄的局和球都會保留。"}
        </p>
        {undone && (
          <UndoButton
            label={undone.isOver ? "改回依局數判定" : "恢復比賽"}
            hint={
              undone.isOver
                ? `改由局數決定，判定為「${WINNER_LABELS[undone.result!.winner]}」。`
                : reopened.length > 0
                  ? `比賽會回到進行中，${reopened.join("、")}也會一起恢復，從原本的比分繼續。`
                  : "比賽會回到進行中。"
            }
            onClick={() => request(null)}
          />
        )}
      </div>
      {pending && (
        <ResultQuestion
          change={pending.change}
          isLoading={isSaving}
          teams={teams}
          returnFocusTo={submitRef}
          onCancel={() => setPending(null)}
          onConfirm={() => {
            if (pending.requested)
              pinChoice(pending.requested.winner, pending.requested.sets);
            void send(pending.requested, pending.change);
          }}
        />
      )}
      {conflict && (
        <ConflictQuestion
          setting="比賽結果"
          current={resultLabel(matchStateOf(conflict.current).result)}
          requested={
            conflict.requested === null
              ? "恢復比賽"
              : WINNER_LABELS[conflict.requested.winner]
          }
          returnFocusTo={submitRef}
          onCancel={() => {
            setPicked(null);
            setSetPicks({});
            dismiss();
          }}
          onConfirm={() => {
            dismiss();
            keepOwnChoice(conflict.requested);
          }}
        />
      )}
    </SettingEditor>
  );
};
