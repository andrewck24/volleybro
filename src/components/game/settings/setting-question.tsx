"use client";
import { TeamName } from "@/components/custom/team-name";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { useSettingChange } from "@/hooks/use-setting-change";
import {
  getTeamNames,
  type ResultCard,
  type ResultChange,
  type TeamNames,
} from "@/lib/features/game/helpers";
import type { GameView } from "@/lib/features/game/types";
import { UNSAVED_TITLE } from "@/lib/features/game/unsaved-edit-text";
import { cn } from "@/lib/utils";
import type { ReactNode, RefObject } from "react";

export const SettingQuestion = <T,>({
  setting,
  game,
  isSaving,
  change: { question, submit, send, dismiss },
  describe,
  returnFocusTo,
  onCurrentKeep,
}: {
  setting: string;
  game: GameView | undefined;
  isSaving: boolean;
  change: ReturnType<typeof useSettingChange<T>>;
  describe: (value: T) => string;
  returnFocusTo: RefObject<HTMLElement | null>;
  onCurrentKeep: (current: T) => void;
}) => {
  if (!question) return null;

  if (question.kind === "result")
    return (
      <ResultQuestion
        change={question.change}
        teams={getTeamNames(game)}
        returnFocusTo={returnFocusTo}
        isLoading={isSaving}
        onCancel={dismiss}
        onConfirm={() => void send(question.requested, question.change)}
      />
    );

  return (
    <ConflictQuestion
      setting={setting}
      current={describe(question.current)}
      requested={describe(question.requested)}
      returnFocusTo={returnFocusTo}
      onCancel={() => {
        onCurrentKeep(question.current);
        dismiss();
      }}
      onConfirm={() => {
        dismiss();
        submit(question.requested);
      }}
    />
  );
};

export const ResultQuestion = ({
  change,
  teams,
  notSaved,
  ...props
}: Omit<
  QuestionProps,
  "title" | "action" | "children" | "cancel" | "loadingText"
> & {
  change: ResultChange;
  teams: TeamNames;
  notSaved?: string;
}) =>
  notSaved === undefined ? (
    <Question
      {...props}
      title={`儲存並${change.action}？`}
      action={change.action}
      loadingText={change.opened.length > 0 ? "恢復中" : "儲存中"}
      cancel="取消"
    >
      {change.cards.map((card) => (
        <ScoreCard key={card.label} card={card} teams={teams} />
      ))}
      <AlertDialogDescription className="text-subheadline">
        {change.note}
      </AlertDialogDescription>
    </Question>
  ) : (
    <Question
      {...props}
      title={UNSAVED_TITLE}
      action="返回編輯"
      onConfirm={props.onCancel}
    >
      <AlertDialogDescription className="text-subheadline">
        {notSaved}
      </AlertDialogDescription>
    </Question>
  );

export const ConflictQuestion = ({
  setting,
  current,
  requested,
  ...props
}: Omit<QuestionProps, "title" | "action" | "children" | "cancel"> & {
  setting: string;
  current: string;
  requested: string;
}) => (
  <Question
    {...props}
    title={`${setting}剛被其他人變更`}
    action="改成我選的"
    cancel="保留目前的"
  >
    <AlertDialogDescription className="text-subheadline">
      {`目前是「${current}」。要改成你選的「${requested}」嗎？`}
    </AlertDialogDescription>
  </Question>
);

type QuestionProps = {
  title: string;
  action: string;
  cancel?: string;
  returnFocusTo?: RefObject<HTMLElement | null>;
  isLoading?: boolean;
  loadingText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  children: ReactNode;
};

const Question = ({
  title,
  action,
  cancel,
  returnFocusTo,
  isLoading = false,
  loadingText,
  onConfirm,
  onCancel,
  children,
}: QuestionProps) => (
  <AlertDialog
    open
    canCloseWithEscape={!isLoading}
    onOpenChange={(open, details) => {
      if (isLoading) details.cancel();
      else if (!open) onCancel();
    }}
  >
    <AlertDialogContent finalFocus={returnFocusTo}>
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
      </AlertDialogHeader>
      <AlertDialogBody>{children}</AlertDialogBody>
      <AlertDialogFooter>
        {cancel !== undefined && (
          <AlertDialogCancel disabled={isLoading}>{cancel}</AlertDialogCancel>
        )}
        <Button
          key={action}
          autoFocus={cancel === undefined}
          loading={isLoading}
          loadingText={loadingText}
          onClick={onConfirm}
        >
          {action}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

const ScoreCard = ({
  card: { label, home, away, winner },
  teams,
}: {
  card: ResultCard;
  teams: TeamNames;
}) => (
  <div className="@container rounded-lg bg-secondary px-2 py-3">
    <div className="grid grid-cols-[minmax(0,4fr)_minmax(0,3fr)_minmax(0,4fr)] items-center gap-1.5 text-center @max-[12rem]:grid-cols-2">
      <Half
        score={home}
        team={teams.home}
        className={
          winner === "home"
            ? "border-primary bg-primary/15 text-primary-text"
            : ""
        }
        isWinner={winner === "home"}
      />
      <span className="text-sm text-muted-foreground @max-[12rem]:order-first @max-[12rem]:col-span-2">
        {label}
        {winner === null && <span className="block">進行中</span>}
        {winner === "draw" && <span className="block">和局</span>}
      </span>
      <Half
        score={away}
        team={teams.away}
        className={
          winner === "away"
            ? "border-destructive bg-destructive/15 text-destructive-text"
            : ""
        }
        isWinner={winner === "away"}
      />
    </div>
  </div>
);

const Half = ({
  score,
  team,
  isWinner,
  className,
}: {
  score: number;
  team: string;
  isWinner: boolean;
  className: string;
}) => (
  <div
    className={cn(
      "flex min-w-0 flex-col items-center gap-0.5 rounded-md border-b-3 border-transparent px-1 pt-2 pb-1.5",
      className,
    )}
  >
    <span className="text-4xl leading-none font-bold tabular-nums">
      {score}
    </span>
    <TeamName className="text-center text-sm text-foreground">{team}</TeamName>
    {isWinner && <span className="sr-only">勝方</span>}
  </div>
);
