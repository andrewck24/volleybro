import {
  composeEntryActions,
  type EntryAction,
} from "@/components/game/entry/last-entry-rule";
import { Rally } from "@/components/game/entry/rally";
import { Substitution } from "@/components/game/entry/substitution";
import { EntryType, type Score } from "@/entities/game";
import type { FailedWriteAction } from "@/lib/features/game/pending-writes";
import type {
  EntryView,
  GamePlayerView,
  RallyDraftView,
} from "@/lib/features/game/types";
import { cn } from "@/lib/utils";
import { useHydrated } from "@/hooks/use-hydrated";
import { format } from "date-fns";
import { useState } from "react";
import { RiErrorWarningLine } from "react-icons/ri";

const FOCUS_RING_CLASS =
  "outline-none focus-visible:inset-ring-2 focus-visible:inset-ring-ring";

export const Entry = ({
  entry,
  score,
  players,
  onClick,
  className,
  trailingIcon,
}: {
  entry?: EntryView | RallyDraftView;
  score: Score;
  players: GamePlayerView[];
  onClick?: () => void;
  className?: string;
  trailingIcon?: React.ReactNode;
}) => {
  if (!entry?.type) return null;

  return (
    <EntryContainer
      onClick={onClick}
      className={className}
      trailingIcon={trailingIcon}
    >
      {entry.type === EntryType.RALLY ? (
        <Rally data={entry} score={score} players={players} />
      ) : entry.type === EntryType.SUBSTITUTION ? (
        <Substitution data={entry} players={players} />
      ) : null}
    </EntryContainer>
  );
};

const EntryContainer = ({
  onClick,
  className,
  trailingIcon,
  children,
}: {
  onClick?: () => void;
  className?: string;
  trailingIcon?: React.ReactNode;
  children: React.ReactNode;
}) => {
  const containerClassName = cn(
    "relative flex w-full flex-none basis-8 flex-row items-center justify-start gap-1 rounded-md p-1 pr-8",
    className,
  );
  const content = (
    <>
      {children}
      <span
        data-testid="entry-trailing-icon"
        className="pointer-events-none absolute inset-y-0 right-0 flex w-8 items-center justify-end pr-2 [&>*]:size-5"
      >
        {trailingIcon}
      </span>
    </>
  );

  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className={cn(containerClassName, "text-left", FOCUS_RING_CLASS)}
    >
      {content}
    </button>
  ) : (
    <div className={containerClassName}>{content}</div>
  );
};

export const EntryText = ({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) => (
  <p
    className={cn(
      "flex h-6 min-w-0 flex-1 flex-row items-center gap-1 truncate px-1 text-[1.375rem] narrow:gap-0.5 narrow:px-0.5 narrow:text-lg",
      "max-w-[calc(100%-9rem)] border-l-2",
      "stroke-[3px] [&>svg]:size-6 narrow:[&>svg]:size-5",
      className,
    )}
  >
    {children}
  </p>
);

export const EntryPlayerNumber = ({
  isEmpty = false,
  children,
}: {
  isEmpty?: boolean;
  children: React.ReactNode;
}) => (
  <span
    aria-hidden={isEmpty || undefined}
    className="flex size-6 shrink-0 items-center justify-center text-[1.375rem] font-semibold narrow:size-5 narrow:text-lg"
  >
    {children}
  </span>
);

const actionLabel: Record<EntryAction, string> = {
  edit: "編輯",
  delete: "刪除",
  rollbackToHere: "回溯並重新記錄至此",
};

const ENTRY_ACTION_CLASS = "touch-target shrink-0 rounded px-2 py-1 text-sm";

const EntryRowActions = ({
  actions,
  onEdit,
  onDelete,
  onRollbackToHere,
}: {
  actions: EntryAction[];
  onEdit?: () => void;
  onDelete?: () => void;
  onRollbackToHere?: () => void;
}) => (
  <>
    {actions.map((action) => (
      <button
        key={action}
        type="button"
        data-testid={`entry-action-${action}`}
        onClick={(e) => {
          e.stopPropagation();
          if (action === "edit") onEdit?.();
          else if (action === "delete") onDelete?.();
          else onRollbackToHere?.();
        }}
        className={cn(ENTRY_ACTION_CLASS, "text-muted-foreground")}
      >
        {actionLabel[action]}
      </button>
    ))}
  </>
);

const DELETED_PLAYER = "已刪除的球員";

const RecordLine = ({
  playerId,
  at,
  names,
  suffix = "",
}: {
  playerId: string;
  at: string | undefined;
  names: ReadonlyMap<string, string>;
  suffix?: string;
}) => {
  const isHydrated = useHydrated();
  const time = isHydrated && at ? format(new Date(at), "HH:mm") : "";
  return (
    <p className="text-sm text-muted-foreground">
      {names.get(playerId) ?? DELETED_PLAYER}
      {suffix} · {time}
    </p>
  );
};

const FAILED_WRITE_LABELS: Record<FailedWriteAction, string> = {
  retry: "重試",
  discard: "捨棄",
  fix: "修正",
};

export const EntryRow = ({
  entry,
  score,
  players,
  isLatest,
  onEdit,
  onDelete,
  onRollbackToHere,
  expanded: expandedProp,
  onToggleExpand,
  failedAction,
  onRetry,
  onDiscard,
  recorderNames,
  interactive = true,
  className,
}: {
  entry: EntryView;
  score: Score;
  players: GamePlayerView[];
  isLatest: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  onRollbackToHere?: () => void;
  expanded?: boolean;
  onToggleExpand?: () => void;
  failedAction?: FailedWriteAction | null;
  onRetry?: () => void;
  onDiscard?: () => void;
  recorderNames?: ReadonlyMap<string, string>;
  interactive?: boolean;
  className?: string;
}) => {
  const [localExpanded, setLocalExpanded] = useState(false);
  const expanded = expandedProp ?? localExpanded;
  const toggleExpand = onToggleExpand ?? (() => setLocalExpanded((v) => !v));

  const actions = composeEntryActions(isLatest).filter(
    (a) => a === "edit" && onEdit !== undefined,
  );
  const onFailedAction = failedAction
    ? { retry: onRetry, discard: onDiscard, fix: onEdit }[failedAction]
    : undefined;

  const Header = interactive ? "button" : "div";

  return (
    <div
      data-testid="entry-row"
      data-expanded={expanded}
      className={cn("flex w-full flex-col", className)}
      onClick={interactive ? toggleExpand : undefined}
    >
      <Header
        {...(interactive && {
          type: "button",
          "aria-expanded": expanded,
          className: cn(
            "group/row block w-full rounded-md text-left",
            FOCUS_RING_CLASS,
          ),
        })}
      >
        <Entry
          entry={entry}
          score={score}
          players={players}
          className={cn(
            failedAction &&
              "ring-1 ring-error ring-inset group-focus-visible/row:ring-0 pointer-coarse:min-h-control",
          )}
          trailingIcon={
            failedAction && (
              <RiErrorWarningLine
                role="img"
                aria-label="送出失敗"
                className="text-error-text"
              />
            )
          }
        />
      </Header>
      <div
        data-testid="entry-row-expanded"
        data-base-ui-swipe-ignore="x"
        data-open={expanded}
        inert={!expanded}
        className="grid transition-[grid-template-rows] duration-200 ease-out"
        style={{ gridTemplateRows: expanded ? "1fr" : "0fr" }}
      >
        <div className="overflow-hidden">
          {recorderNames && entry.recordedBy && (
            <div className="px-1 pt-2">
              <RecordLine
                playerId={entry.recordedBy}
                at={entry.recordedAt}
                names={recorderNames}
              />
              {entry.editedBy && (
                <RecordLine
                  playerId={entry.editedBy}
                  at={entry.editedAt}
                  names={recorderNames}
                  suffix=" 編輯"
                />
              )}
            </div>
          )}
          <div className="flex flex-row flex-wrap items-center gap-2 py-2">
            <EntryRowActions
              actions={actions}
              onEdit={onEdit}
              onDelete={onDelete}
              onRollbackToHere={onRollbackToHere}
            />
            {failedAction && (
              <button
                type="button"
                disabled={!onFailedAction}
                onClick={(e) => {
                  e.stopPropagation();
                  onFailedAction?.();
                }}
                className={cn(ENTRY_ACTION_CLASS, "text-error-text")}
              >
                {FAILED_WRITE_LABELS[failedAction]}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
