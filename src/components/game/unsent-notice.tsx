"use client";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, Link } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { usePendingWritesContext } from "@/hooks/use-pending-writes";
import {
  failedWriteAction,
  isRejectedWrite,
} from "@/lib/features/game/pending-writes";
import { refusedWriteAdvice } from "@/lib/features/game/refused-write-advice";
import type { PendingEntry } from "@/lib/features/game/types";
import { overviewAddress } from "@/lib/match-address";
import { useAppSelector } from "@/lib/redux/hooks";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { RiErrorWarningLine } from "react-icons/ri";

export const writesHaveStopped = (items: readonly PendingEntry[]) =>
  items.length > 0 && items.every((item) => item.nextAttemptAt === null);

export const UnsentNotice = ({
  gameId,
  setIndex,
  onFix,
}: {
  gameId: string;
  setIndex: number;
  onFix?: (entryId: string) => void;
}) => {
  const { retry, discard } = usePendingWritesContext();
  const pendingWrites = useAppSelector((state) => state.pendingWrites);
  const [isRetrying, setIsRetrying] = useState(false);
  const regionRef = useRef<HTMLDivElement>(null);
  const hasFocusRef = useRef(false);
  const [isListening, setIsListening] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsListening(true));
    return () => clearTimeout(timer);
  }, []);

  useLayoutEffect(() => {
    const focused = document.activeElement;
    if (hasFocusRef.current && (!focused || focused === document.body))
      regionRef.current?.focus({ preventScroll: true });
  });

  const items = pendingWrites.pending.filter(
    (p) => p.gameId === gameId && p.setIndex === setIndex,
  );
  const isStopped = writesHaveStopped(items);
  const rejected = items.filter(isRejectedWrite);
  const refused = rejected.find((p) => p.isEdit !== true) ?? rejected[0];
  const action = refused
    ? failedWriteAction(pendingWrites, refused.entry.id)
    : null;
  const canRetry = action !== "fix" && rejected.length < items.length;

  const handleRetry = () => {
    if (isRetrying) return;
    setIsRetrying(true);
    void retry().finally(() => setIsRetrying(false));
  };

  return (
    <div
      ref={regionRef}
      role="status"
      tabIndex={-1}
      className="w-full outline-hidden"
      onFocus={() => {
        hasFocusRef.current = true;
      }}
      onBlur={({ currentTarget, relatedTarget }) => {
        if (relatedTarget && !currentTarget.contains(relatedTarget))
          hasFocusRef.current = false;
      }}
    >
      {isListening && (isStopped || (isRetrying && items.length > 0)) && (
        <Alert role={undefined} variant="error" className="my-2">
          <RiErrorWarningLine aria-hidden />
          <AlertTitle>
            {isRetrying
              ? "正在重新送出…"
              : `第 ${setIndex + 1} 局有 ${items.length} 筆紀錄送不出去`}
          </AlertTitle>
          {!isRetrying && (
            <AlertDescription>
              {refused ? refusedWriteAdvice(refused) : "紀錄已保存在這台裝置。"}
            </AlertDescription>
          )}
          <div className="flex flex-wrap gap-2">
            {(canRetry || isRetrying) && (
              <Button
                variant="outline"
                aria-disabled={isRetrying}
                onClick={handleRetry}
              >
                {isRetrying && <Spinner aria-hidden />}
                重試
              </Button>
            )}
            {!isRetrying && action === "discard" && (
              <Button
                variant="outline-destructive"
                onClick={() => discard(refused!.entry.id)}
              >
                捨棄
              </Button>
            )}
            {!isRetrying &&
              action === "fix" &&
              (onFix ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    regionRef.current?.focus({ preventScroll: true });
                    onFix(refused!.entry.id);
                  }}
                >
                  修正
                </Button>
              ) : (
                <Link variant="outline" href={overviewAddress(gameId)}>
                  到比賽總覽修正
                </Link>
              ))}
          </div>
        </Alert>
      )}
    </div>
  );
};
