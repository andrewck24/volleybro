"use client";

import { authClient } from "@/lib/auth-client";
import { usePendingWriteQueue } from "@/hooks/use-pending-writes";
import { useActiveTeamPreference } from "@/hooks/use-active-team-preference";
import { useState } from "react";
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
  const [errorMessage, setErrorMessage] = useState("");

  const handleSignOut = async () => {
    setErrorMessage("");
    try {
      const { error } = await authClient.signOut();
      if (error) throw error;
    } catch {
      setErrorMessage(
        navigator.onLine
          ? "登出失敗，請再試一次"
          : "目前沒有網路，連線後才能登出",
      );
      return;
    }
    await mutate(() => true, undefined, { revalidate: false });
    clear();
    forgetRecorder();
    router.push("/auth/sign-in");
  };

  return (
    <>
      <Menu className="w-full" />
      <div className="mt-4 grid w-full px-4">
        <p
          role="alert"
          className={errorMessage ? "mb-2 text-sm text-destructive" : "sr-only"}
        >
          {errorMessage}
        </p>
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="ghost-destructive" />}>
            登出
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
