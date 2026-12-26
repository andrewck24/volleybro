"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useSyncExternalStore,
} from "react";
import type {
  DefaultValues,
  FieldValues,
  UseFormProps,
  UseFormReturn,
} from "react-hook-form";
import { useForm, useWatch } from "react-hook-form";

interface UseFormDraftReturn<T extends FieldValues> {
  form: UseFormReturn<T>;
  clearDraft: () => void;
}

const noop = () => () => {};

function readDraft(key: string) {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function parseDraft<T extends FieldValues>(draftJson: string | null) {
  if (!draftJson) return null;
  try {
    return JSON.parse(draftJson) as Partial<DefaultValues<T>>;
  } catch {
    return null;
  }
}

export function useFormDraft<T extends FieldValues>(
  key: string,
  options?: UseFormProps<T>,
): UseFormDraftReturn<T> {
  const draftJson = useSyncExternalStore(
    noop,
    () => readDraft(key),
    () => null,
  );
  const draft = parseDraft<T>(draftJson);
  const withDraft = (stored: Partial<DefaultValues<T>> | null) =>
    ({
      ...(options?.defaultValues ?? {}),
      ...(stored ?? {}),
    }) as DefaultValues<T>;

  const form = useForm<T>({ ...options, defaultValues: withDraft(draft) });

  const restoreDraftHiddenByHydration = useEffectEvent(() => {
    const stored = parseDraft<T>(readDraft(key));
    if (stored) form.reset(withDraft(stored));
  });
  useEffect(() => restoreDraftHiddenByHydration(), []);

  const watchedValues = useWatch({ control: form.control });
  const { isDirty } = form.formState;

  useEffect(() => {
    if (!isDirty) return;
    try {
      sessionStorage.setItem(key, JSON.stringify(watchedValues));
    } catch (e) {
      console.warn("[useFormDraft] Failed to persist draft:", e);
    }
  }, [key, watchedValues, isDirty]);

  const clearDraft = useCallback(() => {
    try {
      sessionStorage.removeItem(key);
    } catch {}
  }, [key]);

  return { form, clearDraft };
}
