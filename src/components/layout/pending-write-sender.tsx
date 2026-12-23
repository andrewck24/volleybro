"use client";

import { useEffect } from "react";
import {
  usePendingWriteCache,
  usePendingWriteQueue,
} from "@/hooks/use-pending-writes";
import { apiClient } from "@/lib/api/api-client";

async function confirmRecorder() {
  const session = await apiClient<{ user?: { id: string } } | null>(
    "/api/auth/get-session?disableCookieCache=true",
    { cache: "no-store" },
  );
  return session?.user?.id;
}

export function PendingWriteSender() {
  const queue = usePendingWriteQueue();
  const cache = usePendingWriteCache();
  useEffect(() => queue.startSender(cache, confirmRecorder), [cache, queue]);
  return null;
}
