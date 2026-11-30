"use client";

import { authClient } from "@/lib/auth-client";
import { forgetRecorder } from "@/lib/features/game/pending-writes-storage";
import { useActiveTeamPreference } from "@/hooks/use-active-team-preference";
import { useRouter } from "next/navigation";
import { useSWRConfig } from "swr";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHandle,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Item } from "@/components/ui/item";
import Menu from "@/components/user/menu";

const User = () => {
  const router = useRouter();
  const { clear } = useActiveTeamPreference();
  const { mutate } = useSWRConfig();

  const handleSignOut = async () => {
    await mutate(() => true, undefined, { revalidate: false });
    clear();
    forgetRecorder();
    await authClient.signOut();
    router.push("/auth/sign-in");
  };

  return (
    <>
      <Menu className="w-full" />
      <Card className="w-full">
        <Drawer>
          <DrawerTrigger asChild>
            <Item
              asChild
              variant="outline"
              className="justify-center text-base text-destructive-text"
            >
              <button type="button">登出</button>
            </Item>
          </DrawerTrigger>
          <DrawerContent className="mx-auto max-w-page">
            <DrawerHandle />
            <DrawerHeader className="px-(--page-gutter) text-left">
              <DrawerTitle>登出</DrawerTitle>
              <DrawerDescription>
                確定要登出嗎？登出後需重新登入才能使用。
              </DrawerDescription>
            </DrawerHeader>
            <DrawerFooter className="px-(--page-gutter) pb-[max(1rem,env(safe-area-inset-bottom))]">
              <Button variant="outline-destructive" onClick={handleSignOut}>
                登出
              </Button>
              <DrawerClose asChild>
                <Button variant="outline">取消</Button>
              </DrawerClose>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
      </Card>
    </>
  );
};

export default User;
