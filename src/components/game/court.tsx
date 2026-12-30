"use client";
import {
  AdjustButton,
  Court,
  Inside,
  Outside,
  PlaceholderCard,
  PlayerCard,
  SubIndicator,
} from "@/components/custom/court";
import { gameActions } from "@/lib/features/game/game-slice";
import { useLineup } from "@/lib/features/game/hooks/use-lineup";
import type { GameDraftMode } from "@/lib/features/game/types";
import { useAppDispatch, useAppSelector } from "@/lib/redux/hooks";
import { cn } from "@/lib/utils";

export const GameCourt = ({
  gameId,
  mode,
  isHeightConstrained = true,
}: {
  gameId: string;
  mode: GameDraftMode;
  isHeightConstrained?: boolean;
}) => {
  const dispatch = useAppDispatch();
  const setIndex = useAppSelector((state) => state.game.setIndex);
  const { status, entryDraft: draft } = useAppSelector(
    (state) => state.game[mode],
  );
  const { starting, liberos } = useLineup(gameId, setIndex, status);

  if (status.isSetInProgress === false) {
    return (
      <Court isHeightConstrained={isHeightConstrained}>
        <Outside className="inner">
          <AdjustButton />
          {Array.from({ length: 2 }).map((_, index) => (
            <PlaceholderCard key={index} />
          ))}
        </Outside>
        <Inside>
          {Array.from({ length: 6 }).map((_, index) => (
            <PlaceholderCard key={index} />
          ))}
        </Inside>
      </Court>
    );
  }

  return (
    <Court
      isHeightConstrained={isHeightConstrained}
      className={cn(
        "touch-manipulation",
        status.panel === "substitutes" && "min-h-0 shrink overflow-hidden",
      )}
    >
      <Outside className="inner">
        <AdjustButton />
        {liberos.map((player, index) => (
          <PlayerCard
            key={index}
            player={player as Parameters<typeof PlayerCard>[0]["player"]}
            toggled={draft.player?.id === player.id}
            list="liberos"

            onClick={() => {}}
          >
            {player.sub?.id && player.sub?.entryIndex?.out === undefined && (
              <SubIndicator number={player.sub.number ?? 0} />
            )}
          </PlayerCard>
        ))}
      </Outside>
      <Inside>
        {starting.map((player, index) => {
          const courtPosition = index + 1;
          return (
            <PlayerCard
              key={index}
              player={player as Parameters<typeof PlayerCard>[0]["player"]}
              toggled={draft.player?.id === player.id}
              list="starting"
              courtPosition={courtPosition}
              onClick={() =>
                dispatch(
                  gameActions.setEntryDraftPlayer({
                    mode,
                    id: player.id!,
                    courtPosition,
                  }),
                )
              }
            >
              {player.sub?.id && player.sub?.entryIndex?.out === undefined && (
                <SubIndicator number={player.sub.number ?? 0} />
              )}
            </PlayerCard>
          );
        })}
      </Inside>
    </Court>
  );
};
