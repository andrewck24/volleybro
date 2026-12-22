"use client";

import { authClient } from "@/lib/auth-client";
import { usePendingWriteQueue } from "@/hooks/use-pending-writes";
import { useActiveTeamPreference } from "@/hooks/use-active-team-preference";
import { useRouter } from "next/navigation";
import { useSWRConfig } from "swr";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogBody,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import Menu from "@/components/user/menu";

const User = () => {
  const router = useRouter();
  const { forgetRecorder } = usePendingWriteQueue();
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
      <div className="mt-4 grid w-full px-4">
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost-destructive">登出</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>確定要登出嗎？</AlertDialogTitle>
            </AlertDialogHeader>
            <AlertDialogBody>
              <AlertDialogDescription>
                登出後需重新登入才能使用。
              </AlertDialogDescription>
            </AlertDialogBody>
            <AlertDialogFooter>
              <AlertDialogCancel>取消</AlertDialogCancel>
              <AlertDialogAction
                variant="outline-destructive"
                onClick={handleSignOut}
              >
                登出
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </>
  );
};

export default User;
