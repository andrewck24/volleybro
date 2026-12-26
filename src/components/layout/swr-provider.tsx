"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { SWRConfig, useSWRConfig } from "swr";
import { ReadErrorContext } from "@/components/custom/error/read-error-context";
import {
  API_UNAUTHORIZED_EVENT,
  ApiClientError,
  UNAUTHORIZED_STATUS,
} from "@/lib/api/api-client";
import { handle401Redirect, showErrorToast } from "@/lib/api/error-toast";
import { kindOfReadError, type ReadErrorKind } from "@/lib/api/read-error";
import { useToast } from "@/components/ui/use-toast";

const countIn = <Key,>(counts: Map<Key, number>, key: Key) => {
  counts.set(key, (counts.get(key) ?? 0) + 1);
  return () => {
    const remaining = (counts.get(key) ?? 1) - 1;
    if (remaining) counts.set(key, remaining);
    else counts.delete(key);
  };
};

const useReadAgainAfterRestore = () => {
  const { cache, mutate } = useSWRConfig();

  useEffect(() => {
    const keysBeingRead = () =>
      new Set(
        Array.from(cache.keys()).filter((key) => cache.get(key)?.isValidating),
      );
    let leftBeingRead = new Set<string>();
    const handlePageHide = () => {
      leftBeingRead = keysBeingRead();
    };
    const handlePageShow = ({ persisted }: PageTransitionEvent) => {
      if (!persisted) return;
      const beingRead = keysBeingRead();
      for (const key of Array.from(cache.keys()))
        if (!beingRead.has(key) || leftBeingRead.has(key)) void mutate(key);
    };
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [cache, mutate]);
};

export function SWRProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { toast } = useToast();
  useReadAgainAfterRestore();

  const routerRef = useRef(router);
  const toastRef = useRef(toast);
  useEffect(() => {
    routerRef.current = router;
    toastRef.current = toast;
  }, [router, toast]);

  useEffect(() => {
    let redirecting = false;
    const handleUnauthorized = () => {
      if (redirecting) return;
      redirecting = true;
      handle401Redirect(routerRef.current, toastRef.current);
    };
    window.addEventListener(API_UNAUTHORIZED_EVENT, handleUnauthorized);
    return () =>
      window.removeEventListener(API_UNAUTHORIZED_EVENT, handleUnauthorized);
  }, []);

  const inlineErrors = useRef(new Map<unknown, number>());
  const shownKinds = useRef(new Map<ReadErrorKind, number>());
  const lastReadToast = useRef<{
    kind: ReadErrorKind;
    key: string | undefined;
    dismiss: () => void;
  }>(null);
  const pendingErrors = useRef(new Map<unknown, string | undefined>());
  const failingReads = useRef(new Set<string>());
  const toastedErrors = useRef(new WeakSet<ApiClientError>());
  const [errorRevision, scheduleErrorCheck] = useReducer(
    (revision: number) => revision + 1,
    0,
  );

  const report = useCallback((error: unknown, key?: string) => {
    if (error instanceof ApiClientError && error.status === UNAUTHORIZED_STATUS)
      return;
    pendingErrors.current.set(error, key ?? pendingErrors.current.get(error));
    scheduleErrorCheck();
  }, []);

  const handleReadSuccess = useCallback((_data: unknown, key: string) => {
    failingReads.current.delete(key);
  }, []);

  const registerInline = useCallback(
    (error: unknown) => countIn(inlineErrors.current, error),
    [],
  );

  const registerShownKind = useCallback((kind: ReadErrorKind) => {
    const shown = lastReadToast.current;
    if (shown?.kind === kind) {
      shown.dismiss();
      if (shown.key !== undefined) failingReads.current.delete(shown.key);
      lastReadToast.current = null;
    }
    return countIn(shownKinds.current, kind);
  }, []);

  useEffect(
    function toastErrorsWithoutInlineState() {
      const pending = pendingErrors.current;
      const errors = Array.from(pending);
      pending.clear();
      for (const [error, key] of errors) {
        if (inlineErrors.current.has(error)) continue;
        const kind = kindOfReadError(error);
        if (shownKinds.current.has(kind)) continue;
        if (error instanceof ApiClientError) {
          if (toastedErrors.current.has(error)) continue;
          toastedErrors.current.add(error);
        }
        if (key !== undefined) {
          if (failingReads.current.has(key)) continue;
          failingReads.current.add(key);
        }
        const { dismiss } = showErrorToast(error, toastRef.current);
        lastReadToast.current = { kind, key, dismiss };
      }
    },
    [errorRevision],
  );

  const readErrors = useMemo(
    () => ({ report, registerInline, registerShownKind }),
    [report, registerInline, registerShownKind],
  );

  return (
    <ReadErrorContext.Provider value={readErrors}>
      <SWRConfig value={{ onError: report, onSuccess: handleReadSuccess }}>
        {children}
      </SWRConfig>
    </ReadErrorContext.Provider>
  );
}
