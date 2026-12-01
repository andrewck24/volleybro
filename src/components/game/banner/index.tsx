"use client";
import { Scores } from "@/components/game/banner/scores";
import { Teams } from "@/components/game/banner/teams";
import { Button, Link } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { MatchPhase } from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import { phase as phaseText } from "@/lib/constants/match";
import type { MatchView } from "@/lib/features/game/types";
import { RiFileListLine, RiInformationLine } from "react-icons/ri";

export const Banner = ({ gameId }: { gameId: string }) => {
  const { game } = useGame(gameId);

  return (
    <div className="flex w-full flex-col items-center justify-center bg-card px-4 py-2">
      <Info info={game!.info} />
      <Teams gameId={gameId} />
      <Scores sets={game!.sets} />
      <div className="grid w-full grid-cols-2 gap-2 py-2">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline" size="lg">
              <RiInformationLine />
              賽事資訊
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>賽事資訊</DialogTitle>
              <DialogDescription srOnly>比賽雙方的完整隊名</DialogDescription>
            </DialogHeader>
            <DialogBody>
              <dl className="grid gap-1">
                <dt className="text-muted-foreground">我方</dt>
                <dd className="wrap-anywhere">
                  {game!.teams.home.name || "我方"}
                </dd>
                <dt className="mt-2 text-muted-foreground">對手</dt>
                <dd className="wrap-anywhere">
                  {game!.teams.away.name || "對手"}
                </dd>
              </dl>
            </DialogBody>
          </DialogContent>
        </Dialog>
        <Link href={`/game/${gameId}/sets`} size="lg">
          <RiFileListLine />
          賽事記錄
        </Link>
      </div>
    </div>
  );
};

const Info = ({ info }: { info: MatchView }) => {
  const { name, phase, number, location } = info;

  return (
    <div className="flex w-full flex-col items-center justify-center px-4 pt-2 text-muted-foreground">
      <p>
        {name || "未知賽事"}
        {phase != null &&
          phase !== MatchPhase.NONE &&
          ` - ${getPhaseText(phase)}`}
        {number && ` - #${number}`}
      </p>
      <p>
        {location?.hall || "未知場地"}
        {location?.city && `, ${location.city}`}
      </p>
    </div>
  );
};

const getPhaseText = (phase: MatchPhase): string => {
  switch (phase) {
    case MatchPhase.ELIM:
      return phaseText.elim;
    case MatchPhase.SEED:
      return phaseText.seed;
    case MatchPhase.QUAL:
      return phaseText.qual;
    case MatchPhase.FINAL:
      return phaseText.final;
    default:
      return "";
  }
};
