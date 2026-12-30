"use client";
import { EntryRow } from "@/components/game/entry";
import { isLatestEntry } from "@/components/game/entry/last-entry-rule";
import {
  PreviewCard,
  useEntryDraftPreview,
  type PreviewCardProps,
} from "@/components/game/preview";
import { DRAWER_SURFACE_CLASS_NAME } from "@/components/ui/drawer";
import { Separator } from "@/components/ui/separator";
import { runningScores, type Score } from "@/entities/game";
import { useOtherRecordersEntries } from "@/hooks/use-pending-writes";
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
import { Drawer } from "@base-ui/react/drawer";
import { createSelector } from "@reduxjs/toolkit";
import {
  useEffect,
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

export type IndexedEntry = {
  entry: EntryView;
  score: Score;
  originalIndex: number;
};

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

const useScrollAfterPullDown = (expanded: boolean) => {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!expanded) return;
    let startY: number | null = null;
    let hasPulledDown = false;

    const handleTouchStart = ({ target, touches }: TouchEvent) => {
      const list = listRef.current;
      const isAtListTop =
        touches.length === 1 &&
        target instanceof Node &&
        !!list?.contains(target) &&
        list.scrollTop <= 0;
      startY = isAtListTop ? touches[0]!.clientY : null;
      hasPulledDown = false;
    };

    const handleTouchMove = ({ touches, cancelable }: TouchEvent) => {
      if (startY === null || touches.length !== 1 || !cancelable) return;
      const pulledUp = startY - touches[0]!.clientY;
      if (pulledUp < 0) hasPulledDown = true;
      if (hasPulledDown && listRef.current) {
        listRef.current.scrollTop = Math.max(0, pulledUp);
      }
    };

    window.addEventListener("touchstart", handleTouchStart, true);
    window.addEventListener("touchmove", handleTouchMove, true);
    return () => {
      window.removeEventListener("touchstart", handleTouchStart, true);
      window.removeEventListener("touchmove", handleTouchMove, true);
    };
  }, [expanded]);

  return listRef;
};

const useHasPainted = () => {
  const [hasPainted, setHasPainted] = useState(false);

  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setHasPainted(true));
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return hasPainted;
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
  uneditableEntryIds,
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
  uneditableEntryIds?: ReadonlySet<string>;
  failedWrites?: ReadonlyMap<string, FailedWriteAction>;
  onEntryRetry?: () => void;
  onEntryDiscard?: (entryId: string) => void;
  recorderNames?: ReadonlyMap<string, string>;
  className?: string;
}) => {
  const expanded = state === "expanded";
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [forcedBackCount, setForcedBackCount] = useState(0);
  const openIdx = expanded ? openIndex : null;
  const drawerRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
  const listRef = useScrollAfterPullDown(expanded);
  const wasExpandedRef = useRef(expanded);
  const isPlaced = useHasPainted();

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

  const handleSnapChange = (
    snap: Drawer.Root.SnapPoint | null,
    details: Drawer.Root.SnapPointChangeEventDetails,
  ) => {
    if (snap === null) details.cancel();
    const nowExpanded = snap === EXPANDED_SNAP;
    if (nowExpanded !== expanded) onToggle?.();
  };

  const handleOpenChange = (
    open: boolean,
    details: Drawer.Root.ChangeEventDetails,
  ) => {
    if (open) return;
    details.cancel();
    const isEscape = details.reason === "escape-key";
    const isBackGesture = details.reason === "close-watcher";
    if (isEscape) details.event.preventDefault();
    const isForcedBack = isBackGesture && !details.event.cancelable;
    if (isForcedBack) setForcedBackCount((count) => count + 1);
    if (!expanded && isBackGesture) window.history.back();
    if (expanded && !isForcedBack && (isEscape || isBackGesture)) onToggle?.();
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
      <Drawer.Root
        open
        onOpenChange={handleOpenChange}
        modal={false}
        disablePointerDismissal
        snapPoints={SNAP_POINTS}
        snapToSequentialPoints
        snapPoint={activeSnapPoint}
        onSnapPointChange={handleSnapChange}
      >
        <Drawer.Portal>
          <Drawer.Viewport className="pointer-events-none fixed inset-0 z-40">
            <Drawer.Popup
              key={forcedBackCount}
              ref={drawerRef}
              initialFocus={false}
              finalFocus={false}
              data-slot="DrawerContent"
              data-testid="summary-drawer"
              data-state={state}
              onKeyDownCapture={(event) => {
                if (event.key !== "Tab") return;
                event.stopPropagation();
                if (expanded) wrapFocusAtEdges(event);
              }}
              className={cn(
                DRAWER_SURFACE_CLASS_NAME,
                "pointer-events-auto mx-auto max-w-160 translate-y-[calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px))] pb-[max(0px,calc(var(--safe-area-inset-bottom)-1.5rem))]",
                !isPlaced && "duration-0",
                EXPANDED_HEIGHT,
                className,
              )}
            >
              <Drawer.Title className="sr-only">逐球紀錄</Drawer.Title>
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
              <div
                ref={listRef}
                data-testid="summary-drawer-list"
                className="flex min-h-0 flex-1 touch-auto flex-col overflow-y-auto overscroll-contain px-gutter pt-0.75 pb-6"
              >
                {preview && (
                  <PreviewCard
                    key={preview.entryIndex}
                    entry={preview.entry}
                    score={preview.score}
                    previousEntry={preview.previousEntry}
                    previousScore={preview.previousScore}
                    players={preview.players}
                    isEditing={preview.isEditing}
                    isPulsing={preview.isEditing && !preview.isComplete}
                    isComplete={preview.isComplete}
                    onSubmit={onSubmit}
                    onExpand={onToggle}
                  />
                )}
                {committedToRender.map(({ entry, score, originalIndex }) => (
                  <div key={originalIndex} data-testid="summary-drawer-row">
                    <EntryRow
                      entry={entry}
                      score={score}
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
                      onEdit={
                        uneditableEntryIds?.has(entry.id)
                          ? undefined
                          : () => onEntryClick?.(originalIndex)
                      }
                      onDelete={() => onEntryDelete?.(originalIndex)}
                      onRollbackToHere={() => onEntryRollback?.(originalIndex)}
                      failedAction={
                        uneditableEntryIds?.has(entry.id)
                          ? undefined
                          : failedWrites?.get(entry.id)
                      }
                      onRetry={onEntryRetry}
                      onDiscard={() => onEntryDiscard?.(entry.id)}
                      recorderNames={recorderNames}
                    />
                  </div>
                ))}

                {expanded && <Separator content="比賽開始" />}
              </div>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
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
  const uneditableEntryIds = useOtherRecordersEntries(gameId, setIndex);

  if (!game) return null;
  const entries = game.sets[setIndex]?.entries ?? [];
  const players = game.teams.home.players;

  const recording = preview.hasPreview && preview.isEditing;
  const scores = runningScores(entries);
  const listEntries = entries.map((entry, originalIndex) => ({
    entry,
    score: scores[originalIndex]!,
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
      uneditableEntryIds={uneditableEntryIds}
      onEntryRetry={onEntryRetry}
      onEntryDiscard={onEntryDiscard}
      recorderNames={recorderNames}
      className={className}
    />
  );
};
