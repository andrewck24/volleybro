"use client";
import { DraftRow } from "@/components/game/new/draft-row";
import { DraftQuestion } from "@/components/game/new/draft-question";
import { PlayersList } from "@/components/game/new/players-list";
import { BenchFullNotice } from "@/components/team/bench-full-notice";
import { Button } from "@/components/ui/button";
import {
  SegmentedPicker,
  SegmentedPickerItem,
} from "@/components/ui/segmented-picker";
import { Position, type Lineup } from "@/entities/team";
import {
  matchLineup,
  playersInLineup,
} from "@/lib/features/game/new-game-form";
import {
  substituteLimit,
  withLineupPlayerRemoved,
} from "@/lib/features/team/lineup";
import type { PlayerView } from "@/lib/features/team/types";
import { useId, useState } from "react";

export type RosterDraft = { index: number; lineup?: Lineup };

const EMPTY_LINEUP: Lineup = {
  options: { liberoReplaceMode: 0, liberoReplacePosition: Position.NONE },
  starting: Array.from({ length: 6 }, () => ({ id: null })),
  liberos: [],
  substitutes: [],
};

export const RosterRow = ({
  lineups,
  value,
  players,
  onChange,
}: {
  lineups: Lineup[];
  value: RosterDraft;
  players: PlayerView[];
  onChange: (value: RosterDraft) => void;
}) => (
  <DraftRow
    label="出賽名單"
    value={value}
    summary={`${playersInLineup(value.lineup ?? lineups[value.index], players).length} 人`}
    onChange={onChange}
  >
    {(draft, setDraft) => (
      <RosterFields
        lineups={lineups}
        draft={draft}
        setDraft={setDraft}
        players={players}
      />
    )}
  </DraftRow>
);

const RosterFields = ({
  lineups,
  draft,
  setDraft,
  players,
}: {
  lineups: Lineup[];
  draft: RosterDraft;
  setDraft: (draft: RosterDraft) => void;
  players: PlayerView[];
}) => {
  const [pendingIndex, setPendingIndex] = useState<number>();
  const benchFullId = useId();
  const base = matchLineup(lineups[draft.index], players) ?? EMPTY_LINEUP;
  const lineup = matchLineup(draft.lineup, players) ?? base;
  const included = playersInLineup(lineup, players);
  const includedIds = new Set(included.map(({ id }) => id));
  const remaining = players
    .filter(({ id }) => !includedIds.has(id))
    .sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  const isFull =
    lineup.substitutes.length >= substituteLimit(lineup.liberos.length);

  const update = (next: Lineup) => {
    setDraft({
      index: draft.index,
      lineup: JSON.stringify(base) === JSON.stringify(next) ? undefined : next,
    });
  };

  const handleAdd = (id: string) => {
    const current = new Map(
      lineup.substitutes.map((player) => [player.id, player]),
    );
    const original = base.substitutes.find((player) => player.id === id);
    current.set(id, original ?? { id });

    const restored = base.substitutes.flatMap((player) => {
      const included = current.get(player.id);
      current.delete(player.id);
      return included ? [included] : [];
    });
    update({ ...lineup, substitutes: [...restored, ...current.values()] });
  };

  const handleLineupChange = (value: string) => {
    const index = Number(value);
    if (index === draft.index) return;
    if (draft.lineup) setPendingIndex(index);
    else setDraft({ index });
  };

  return (
    <>
      {lineups.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
          <h3 className="text-body-list font-medium">陣容配置</h3>
          <SegmentedPicker
            label="陣容配置"
            value={String(draft.index)}
            onValueChange={handleLineupChange}
          >
            {lineups.map((_, index) => (
              <SegmentedPickerItem key={index} value={String(index)}>
                {index + 1}
              </SegmentedPickerItem>
            ))}
          </SegmentedPicker>
        </div>
      )}
      <h3 className="text-body-list font-medium">已加入</h3>
      <PlayersList
        players={included}
        action={(player) => (
          <Button
            type="button"
            variant="outline-destructive"
            aria-label={`移除 ${player.name}`}
            onClick={() => {
              const { list, id } = player;
              if (!list) return;
              const index = lineup[list].findIndex((entry) => entry.id === id);
              update(withLineupPlayerRemoved(lineup, list, index));
            }}
          >
            移除
          </Button>
        )}
      />
      <div className="flex flex-wrap items-center gap-x-2 pt-2">
        <h3 className="text-body-list font-medium">從球隊加入</h3>
        {isFull && <BenchFullNotice id={benchFullId} />}
      </div>
      <PlayersList
        players={remaining}
        action={(player) => (
          <Button
            type="button"
            variant="outline"
            aria-label={`加入 ${player.name}`}
            aria-describedby={isFull ? benchFullId : undefined}
            disabled={isFull}
            onClick={() => handleAdd(player.id)}
          >
            加入
          </Button>
        )}
      />
      <DraftQuestion
        open={pendingIndex !== undefined}
        title={`要改用陣容配置 ${(pendingIndex ?? 0) + 1} 嗎？`}
        description="加入和移除的球員會還原。"
        action="改用此陣容"
        canCloseWithEscape
        onCancel={() => setPendingIndex(undefined)}
        onConfirm={() => {
          if (pendingIndex === undefined) return;
          setDraft({ index: pendingIndex });
          setPendingIndex(undefined);
        }}
      />
    </>
  );
};
