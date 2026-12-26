"use client";
import { Teams } from "@/components/game/banner/teams";
import { SetsList } from "@/components/game/sets/list";
import { Card } from "@/components/ui/card";
import { MatchPhase } from "@/entities/game";
import { phase as phaseText } from "@/lib/constants/match";
import type { GameView, MatchView } from "@/lib/features/game/types";

export const Banner = ({ game }: { game: GameView }) => (
  <Card role="region" aria-label="比賽比分" className="w-full gap-2 px-4 py-3">
    <Info info={game.info} />
    <Teams gameId={game.id} />
    <SetsList game={game} />
  </Card>
);

const Info = ({ info }: { info: MatchView }) => {
  const { name, phase, number, location } = info;

  return (
    <div className="flex w-full flex-col items-center justify-center px-2 pt-2 text-center wrap-anywhere text-muted-foreground">
      <p>
        {name || "未知比賽"}
        {phase != null && phase !== MatchPhase.NONE && ` - ${phaseText[phase]}`}
        {number && ` - #${number}`}
      </p>
      <p>
        {location?.hall || "未知場地"}
        {location?.city && `, ${location.city}`}
      </p>
    </div>
  );
};
