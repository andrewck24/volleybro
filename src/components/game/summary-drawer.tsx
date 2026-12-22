"use client";
import { EntryRow } from "@/components/game/entry";
import { isLatestEntry } from "@/components/game/entry/last-entry-rule";
import {
  PreviewCard,
  useEntryDraftPreview,
  type PreviewCardProps,
} from "@/components/game/preview";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { Separator } from "@/components/ui/separator";
import { useGame, useTeamPlayers } from "@/hooks/use-data";
import { gameActions } from "@/lib/features/game/game-slice";
import {
  failedWriteAction,
  type FailedWriteAction,
} from "@/lib/features/game/pending-writes";
import type {
  EntryView,
  GamePlayerView,
  PendingWritesState,
} from "@/lib/features/game/types";
import { useAppDispatch, useAppSelector } from "@/lib/redux/hooks";
import { cn } from "@/lib/utils";
import { createSelector } from "@reduxjs/toolkit";
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

export type SummaryDrawerState = "idle" | "expanded";

export type SummaryDrawerPreview = Omit<PreviewCardProps, "hasPreview"> & {
  entryIndex: number;
};

export type IndexedEntry = { entry: EntryView; originalIndex: number };

const selectFailedWrites = createSelector(
  [(s: { pendingWrites: PendingWritesState }) => s.pendingWrites],
  (pendingWrites) => {
    const actions = new Map<string, FailedWriteAction>();
    for (const { entry } of pendingWrites.pending) {
      const action = failedWriteAction(pendingWrites, entry.id);
      if (action) actions.set(entry.id, action);
    }
    return actions;
  },
);

const PEEK_SNAP = "80px";
const EXPANDED_SNAP = 1;
const SNAP_POINTS = [PEEK_SNAP, EXPANDED_SNAP];
const EXPANDED_HEIGHT = "h-[calc((100dvh-var(--safe-area-inset-top))*0.85)]";

const isInert = (element: Element) => element.closest("[inert]") !== null;

const wrapFocusAtEdges = (event: KeyboardEvent<HTMLElement>) => {
  const drawer = event.currentTarget;
  const controls = Array.from(
    drawer.querySelectorAll<HTMLElement>("button:enabled"),
  ).filter((control) => !isInert(control));
  const first = controls.at(0);
  const last = controls.at(-1);
  const [edge, opposite] = event.shiftKey ? [first, last] : [last, first];
  const focused = document.activeElement;
  if (focused !== edge && focused !== drawer) return;
  event.preventDefault();
  opposite?.focus();
};

export const SummaryDrawerCard = ({
  entries,
  players,
  state,
  preview,
  onToggle,
  onSubmit,
  totalEntries,
  onEntryClick,
  onEntryDelete,
  onEntryRollback,
  failedWrites,
  onEntryRetry,
  onEntryDiscard,
  recorderNames,
  className,
}: {
  entries: IndexedEntry[];
  players: GamePlayerView[];
  state: SummaryDrawerState;
  preview?: SummaryDrawerPreview;
  onToggle?: () => void;
  onSubmit?: () => void;
  totalEntries: number;
  onEntryClick?: (entryIndex: number) => void;
  onEntryDelete?: (entryIndex: number) => void;
  onEntryRollback?: (entryIndex: number) => void;
  failedWrites?: ReadonlyMap<string, FailedWriteAction>;
  onEntryRetry?: () => void;
  onEntryDiscard?: (entryId: string) => void;
  recorderNames?: ReadonlyMap<string, string>;
  className?: string;
}) => {
  const expanded = state === "expanded";
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [snapContainer, setSnapContainer] = useState<HTMLDivElement | null>(
    null,
  );
  const openIdx = expanded ? openIndex : null;
  const drawerRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
  const wasExpandedRef = useRef(expanded);

  useLayoutEffect(() => {
    const hasToggled = expanded !== wasExpandedRef.current;
    wasExpandedRef.current = expanded;
    if (!expanded && !hasToggled) return;
    const focused = document.activeElement;
    const isFocusLost =
      !focused ||
      focused === document.body ||
      isInert(focused) ||
      (hasToggled && focused === drawerRef.current);
    if (isFocusLost) handleRef.current?.focus({ preventScroll: true });
  });

  const orderedCommitted = entries.slice().reverse();
  const committedToRender = expanded
    ? orderedCommitted
    : preview
      ? []
      : orderedCommitted.slice(0, 1);

  const activeSnapPoint = expanded ? EXPANDED_SNAP : PEEK_SNAP;

  const handleSnapChange = (snap: number | string | null) => {
    const nowExpanded = snap === EXPANDED_SNAP;
    if (nowExpanded !== expanded) onToggle?.();
  };

  return (
    <>
      <div
        aria-hidden
        data-testid="summary-drawer-overlay"
        onClick={onToggle}
        className={cn(
          "fixed inset-0 z-40 bg-black/60 transition-opacity duration-300",
          expanded ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      <div
        ref={setSnapContainer}
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0",
          EXPANDED_HEIGHT,
        )}
      />
      <Drawer
        open={snapContainer !== null}
        container={snapContainer}
        onOpenChange={(o) => {
          if (!o && expanded) onToggle?.();
        }}
        modal={false}
        snapPoints={SNAP_POINTS}
        activeSnapPoint={activeSnapPoint}
        setActiveSnapPoint={handleSnapChange}
        shouldScaleBackground={false}
      >
        <DrawerContent
          ref={drawerRef}
          bottomSpacing={24}
          data-testid="summary-drawer"
          data-state={state}
          onKeyDownCapture={(event) => {
            if (event.key !== "Tab") return;
            event.stopPropagation();
            if (expanded) wrapFocusAtEdges(event);
          }}
          onEscapeKeyDown={(e) => {
            if (expanded) {
              e.preventDefault();
              onToggle?.();
            }
          }}
          className={cn(
            "pointer-events-auto mx-auto max-w-160",
            EXPANDED_HEIGHT,
            className,
          )}
        >
          <DrawerTitle className="sr-only">逐球紀錄</DrawerTitle>
          <button
            ref={handleRef}
            data-testid="summary-drawer-handle"
            aria-expanded={expanded}
            aria-label={expanded ? "收合逐球紀錄" : "展開逐球紀錄"}
            onClick={onToggle}
            className="w-full shrink-0 pt-2 pb-0.75"
          >
            <span className="mx-auto block h-1.5 w-10 rounded-full bg-muted-foreground/40" />
          </button>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-(--page-gutter) pt-0.75 pb-6">
            {preview && (
              <PreviewCard
                key={preview.entryIndex}
                entry={preview.entry}
                previousEntry={preview.previousEntry}
                players={preview.players}
                isEditing={preview.isEditing}
                isPulsing={preview.isEditing && !preview.isComplete}
                isComplete={preview.isComplete}
                onSubmit={onSubmit}
                onExpand={onToggle}
              />
            )}
            {committedToRender.map(({ entry, originalIndex }) => (
              <div key={originalIndex} data-testid="summary-drawer-row">
                <EntryRow
                  entry={entry}
                  players={players}
                  isLatest={isLatestEntry(originalIndex, totalEntries)}
                  expanded={openIdx === originalIndex}
                  onToggleExpand={() => {
                    if (!expanded) {
                      onToggle?.();
                      return;
                    }
                    setOpenIndex((cur) =>
                      cur === originalIndex ? null : originalIndex,
                    );
                  }}
                  onEdit={() => onEntryClick?.(originalIndex)}
                  onDelete={() => onEntryDelete?.(originalIndex)}
                  onRollbackToHere={() => onEntryRollback?.(originalIndex)}
                  failedAction={failedWrites?.get(entry.id)}
                  onRetry={onEntryRetry}
                  onDiscard={() => onEntryDiscard?.(entry.id)}
                  recorderNames={recorderNames}
                />
              </div>
            ))}

            {expanded && <Separator content="比賽開始" />}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
};

export const SummaryDrawer = ({
  gameId,
  state: controlledState,
  onToggle: controlledOnToggle,
  onSubmit,
  onEntryRetry,
  onEntryDiscard,
  className,
}: {
  gameId: string;
  state?: SummaryDrawerState;
  onToggle?: () => void;
  onSubmit?: () => void;
  onEntryRetry?: () => void;
  onEntryDiscard?: (entryId: string) => void;
  className?: string;
}) => {
  const [uncontrolledState, setUncontrolledState] =
    useState<SummaryDrawerState>("idle");
  const state = controlledState ?? uncontrolledState;
  const onToggle =
    controlledOnToggle ??
    (() => setUncontrolledState((s) => (s === "idle" ? "expanded" : "idle")));

  const dispatch = useAppDispatch();
  const { game } = useGame(gameId);
  const setIndex = useAppSelector((s) => s.game.setIndex);
  const preview = useEntryDraftPreview(gameId, "general");
  const { players: teamPlayers } = useTeamPlayers(game?.teamId ?? "");
  const recorderNames = useMemo(
    () => teamPlayers && new Map(teamPlayers.map((p) => [p.id, p.name])),
    [teamPlayers],
  );
  const failedWrites = useAppSelector(selectFailedWrites);

  if (!game) return null;
  const entries = game.sets[setIndex]?.entries ?? [];
  const players = game.teams.home.players;

  const recording = preview.hasPreview && preview.isEditing;
  const listEntries = entries.map((entry, originalIndex) => ({
    entry,
    originalIndex,
  }));

  const handleEntryClick = (entryIndex: number) => {
    dispatch(gameActions.setEditingEntryStatus({ game, entryIndex }));
  };

  return (
    <SummaryDrawerCard
      entries={listEntries}
      totalEntries={entries.length}
      players={players}
      state={state}
      preview={recording && preview.hasPreview ? preview : undefined}
      onToggle={onToggle}
      onSubmit={onSubmit}
      onEntryClick={handleEntryClick}
      failedWrites={failedWrites}
      onEntryRetry={onEntryRetry}
      onEntryDiscard={onEntryDiscard}
      recorderNames={recorderNames}
      className={className}
    />
  );
};
