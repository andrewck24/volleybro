"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { SWRConfig } from "swr";
import { ReadErrorContext } from "@/components/custom/error/read-error-context";
import {
  API_UNAUTHORIZED_EVENT,
  ApiClientError,
  UNAUTHORIZED_STATUS,
} from "@/lib/api/api-client";
import { handle401Redirect, showErrorToast } from "@/lib/api/error-toast";
import { useToast } from "@/components/ui/use-toast";

export function SWRProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { toast } = useToast();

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

  const registerInline = useCallback((error: unknown) => {
    const errors = inlineErrors.current;
    errors.set(error, (errors.get(error) ?? 0) + 1);
    return () => {
      const remaining = (errors.get(error) ?? 1) - 1;
      if (remaining) errors.set(error, remaining);
      else errors.delete(error);
    };
  }, []);

  useEffect(
    function toastErrorsWithoutInlineState() {
      const pending = pendingErrors.current;
      const errors = Array.from(pending);
      pending.clear();
      for (const [error, key] of errors) {
        if (inlineErrors.current.has(error)) continue;
        if (error instanceof ApiClientError) {
          if (toastedErrors.current.has(error)) continue;
          toastedErrors.current.add(error);
        }
        if (key !== undefined) {
          if (failingReads.current.has(key)) continue;
          failingReads.current.add(key);
        }
        showErrorToast(error, toastRef.current);
      }
    },
    [errorRevision],
  );

  const readErrors = useMemo(
    () => ({ report, registerInline }),
    [report, registerInline],
  );

  return (
    <ReadErrorContext.Provider value={readErrors}>
      <SWRConfig value={{ onError: report, onSuccess: handleReadSuccess }}>
        {children}
      </SWRConfig>
    </ReadErrorContext.Provider>
  );
}
