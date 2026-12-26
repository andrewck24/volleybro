"use client";

import { authClient } from "@/lib/auth-client";
import {
  usePendingWriteCache,
  usePendingWriteQueue,
} from "@/hooks/use-pending-writes";
import { localStorageActiveTeamPreference } from "@/lib/features/team/active-team-preference-storage";
import { useUser } from "@/hooks/use-data";
import type { PendingSignOut } from "@/lib/features/game/pending-writes/queue";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSWRConfig } from "swr";
import {
  AlertDialog,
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

type Phase =
  | { kind: "confirm" | "preparing" | "signing-out" }
  | { kind: "sending" | "remaining"; count: number };

const CONFIRM: Phase = { kind: "confirm" };

const User = () => {
  const router = useRouter();
  const queue = usePendingWriteQueue();
  const cache = usePendingWriteCache();
  const { user } = useUser();
  const { mutate } = useSWRConfig();
  const [errorMessage, setErrorMessage] = useState("");
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>(CONFIRM);
  const pending = useRef<PendingSignOut | undefined>(undefined);

  useEffect(
    () => () => {
      pending.current?.release();
      pending.current = undefined;
    },
    [],
  );

  function close() {
    pending.current?.release();
    pending.current = undefined;
    setPhase(CONFIRM);
    setOpen(false);
  }

  function reportError() {
    setErrorMessage(
      navigator.onLine
        ? "登出失敗，請再試一次"
        : "目前沒有網路，連線後才能登出",
    );
    close();
  }

  async function finish(task: PendingSignOut) {
    const signedOutUserId =
      user?.id ?? localStorageActiveTeamPreference.load()?.userId;
    setPhase({ kind: "signing-out" });
    await task.settle();
    if (pending.current !== task) return;
    try {
      const { error } = await authClient.signOut();
      if (error) throw error;
    } catch {
      reportError();
      return;
    }
    if (signedOutUserId) {
      localStorageActiveTeamPreference.forgetAccount(signedOutUserId);
    }
    await mutate(() => true, undefined, { revalidate: false });
    queue.forgetRecorder();
    close();
    router.push("/auth/sign-in");
  }

  async function handleConfirm() {
    if (phase.kind !== "confirm" && phase.kind !== "remaining") return;
    setErrorMessage("");
    const task = pending.current ?? queue.beginSignOut(cache, user?.id);
    if (!task) {
      reportError();
      return;
    }
    pending.current = task;
    setPhase({ kind: "preparing" });
    const count = await task.count();
    if (pending.current !== task) return;
    if (count === 0) {
      await finish(task);
      return;
    }
    setPhase({ kind: "sending", count });
    const remaining = await task.send();
    if (pending.current !== task) return;
    if (remaining === 0) await finish(task);
    else setPhase({ kind: "remaining", count: remaining });
  }

  const isRemaining = phase.kind === "remaining";
  const isSigningOut = phase.kind === "signing-out";
  const canConfirm = phase.kind === "confirm" || isRemaining;
  const remainingMessage = isRemaining
    ? `還有 ${phase.count} 筆紀錄沒有送出`
    : "";
  const sending =
    phase.kind === "sending" ? `正在送出 ${phase.count} 筆紀錄…` : "";
  const busyMessage = sending || (isSigningOut ? "正在登出…" : "正在確認紀錄…");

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
        <AlertDialog
          open={open}
          onOpenChange={(nextOpen, details) => {
            if (nextOpen) setOpen(true);
            else if (isSigningOut) details.cancel();
            else close();
          }}
        >
          <AlertDialogTrigger render={<Button variant="ghost-destructive" />}>
            登出
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {remainingMessage || "確定要登出嗎？"}
              </AlertDialogTitle>
            </AlertDialogHeader>
            <AlertDialogBody>
              <AlertDialogDescription>
                {isRemaining
                  ? "這些紀錄會留在這台裝置，等這個帳號再次在這裡登入時送出。"
                  : "登出後需重新登入才能使用。"}
              </AlertDialogDescription>
              <span role="status" aria-atomic="true" className="sr-only">
                {remainingMessage || (canConfirm ? "" : busyMessage)}
              </span>
            </AlertDialogBody>
            <AlertDialogFooter>
              <AlertDialogCancel aria-disabled={isSigningOut}>
                取消
              </AlertDialogCancel>
              {isRemaining && (
                <Button
                  variant="outline-destructive"
                  onClick={() => {
                    if (pending.current) void finish(pending.current);
                  }}
                >
                  仍要登出
                </Button>
              )}
              <Button
                variant={isRemaining ? "default" : "outline-destructive"}
                aria-disabled={!canConfirm}
                onClick={handleConfirm}
              >
                {isRemaining ? "再試一次" : canConfirm ? "登出" : busyMessage}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </>
  );
};

export default User;
