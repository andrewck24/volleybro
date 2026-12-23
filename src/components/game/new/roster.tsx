import { DraftRow } from "@/components/game/new/draft-row";
import { PlayersList } from "@/components/game/new/players-list";
import {
  SegmentedPicker,
  SegmentedPickerItem,
} from "@/components/ui/segmented-picker";
import { playersInLineup } from "@/lib/features/game/new-game-form";
import type { Lineup } from "@/entities/team";
import type { PlayerView } from "@/lib/features/team/types";

export const RosterRow = ({
  lineups,
  lineupIndex,
  players,
  onChange,
}: {
  lineups: Lineup[];
  lineupIndex: number;
  players: PlayerView[] | undefined;
  onChange: (lineupIndex: number) => void;
}) => (
  <DraftRow
    label="出賽名單"
    value={lineupIndex}
    summary={`${playersInLineup(lineups[lineupIndex], players).length} 人`}
    onChange={onChange}
  >
    {(index, select) => (
      <>
        {lineups.length > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-body-list font-medium">陣容配置</h3>
            <SegmentedPicker
              label="陣容配置"
              value={String(index)}
              onValueChange={(value) => select(Number(value))}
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
        <PlayersList players={playersInLineup(lineups[index], players)} />
      </>
    )}
  </DraftRow>
);
