"use client";
import { Card } from "@/components/ui/card";
import {
  Item,
  ItemAvatar,
  ItemContent,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { DarkMode } from "@/components/user/menu/dark-mode";
import { useUser } from "@/hooks/use-data";
import Link from "next/link";
import { RiInformationLine, RiUserLine } from "react-icons/ri";

const Menu = ({ className }: { className?: string }) => {
  const { user } = useUser();

  return (
    <Card className={className}>
      <Item render={user ? <Link href={`/user/${user.id}`} /> : <div />}>
        <ItemMedia>
          <ItemAvatar
            className="size-6"
            src={user?.image}
            alt={user?.name}
            fallback={<RiUserLine />}
          />
        </ItemMedia>
        <ItemContent className="min-w-0">
          <ItemTitle className="max-w-full min-w-0">
            {!user ? (
              <Skeleton className="h-6 w-64" />
            ) : (
              <span className="block min-w-0 truncate">{user.name}</span>
            )}
          </ItemTitle>
        </ItemContent>
      </Item>
      <Item variant="muted" render={<Link href="/user/invitations" />}>
        <ItemContent>
          <ItemTitle>查看邀請</ItemTitle>
        </ItemContent>
      </Item>
      <DarkMode />
      <Item variant="muted" render={<Link href="/user/about" />}>
        <ItemMedia>
          <RiInformationLine />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>關於此 App</ItemTitle>
        </ItemContent>
      </Item>
    </Card>
  );
};

export default Menu;
