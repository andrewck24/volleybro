"use client";
import { PlayersList } from "@/components/team/players/list";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BsGrid3X2Gap } from "react-icons/bs";
import { FiPlus } from "react-icons/fi";

const TeamPlayers = ({
  teamId,
  onEditLineup,
  onAddPlayer,
}: {
  teamId: string;
  onEditLineup: () => void;
  onAddPlayer: () => void;
}) => {
  return (
    <Card>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" size="lg" onClick={onEditLineup}>
          <BsGrid3X2Gap />
          編輯陣容
        </Button>
        <Button variant="secondary" size="lg" onClick={onAddPlayer}>
          <FiPlus />
          新增成員
        </Button>
      </div>
      <PlayersList teamId={teamId} />
    </Card>
  );
};

export default TeamPlayers;
