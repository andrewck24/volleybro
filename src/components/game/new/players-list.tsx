import { Badge } from "@/components/ui/badge";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item";
import type { LineupListPlayer } from "@/lib/features/game/types";
import type { ReactNode } from "react";

type RosterPlayer = Pick<LineupListPlayer, "id" | "name"> &
  Partial<Pick<LineupListPlayer, "number" | "list">>;

export const PlayersList = ({
  players,
  action,
}: {
  players: RosterPlayer[];
  action?: (player: RosterPlayer) => ReactNode;
}) => {
  return (
    <ItemGroup className="flex flex-col">
      {players.map((player) => (
        <Item key={player.id} role="listitem">
          <ItemContent className="min-w-[min(6rem,100%)]">
            <ItemTitle className="block w-full truncate">
              {player.name}
            </ItemTitle>
            <ItemDescription>
              {player.number != null && `#${player.number}`}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <ListBadge list={player.list} />
            {action?.(player)}
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  );
};

const ListBadge = ({ list }: { list?: LineupListPlayer["list"] }) => {
  if (!list || list === "substitutes") return null;

  return (
    <Badge variant={list === "starting" ? "default" : "court"}>
      {list === "starting" ? "先發" : "自由"}
    </Badge>
  );
};
