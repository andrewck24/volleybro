"use client";
import { TeamName } from "@/components/custom/team-name";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogBody,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { ResultCard, ResultChange } from "@/lib/features/game/helpers";
import type { GameView } from "@/lib/features/game/types";
import { cn } from "@/lib/utils";
import type { ReactNode, RefObject } from "react";

type Teams = { home: string; away: string };

export const getTeamNames = (game: GameView | undefined): Teams => ({
  home: game?.teams.home.name || "我方",
  away: game?.teams.away.name || "對手",
});

export const ResultQuestion = ({
  change,
  teams,
  onConfirm,
  ...props
}: Omit<QuestionProps, "title" | "action" | "children" | "cancel"> & {
  change: ResultChange;
  teams: Teams;
}) => (
  <Question
    {...props}
    title={`儲存並${change.action}？`}
    action={change.action}
    cancel="取消"
    onConfirm={onConfirm}
  >
    {change.cards.map((card) => (
      <ScoreCard key={card.label} card={card} teams={teams} />
    ))}
    <AlertDialogDescription className="text-subheadline">
      {change.note}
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
    title={`${setting}剛被改成 ${current}`}
    action={`改成 ${requested}`}
    cancel={`保留 ${current}`}
  >
    <AlertDialogDescription className="text-subheadline">
      {`其他人先儲存了 ${current}。要改成你選的 ${requested}嗎？`}
    </AlertDialogDescription>
  </Question>
);

type QuestionProps = {
  title: string;
  action: string;
  cancel: string;
  returnFocusTo: RefObject<HTMLElement | null>;
  onConfirm: () => void;
  onCancel: () => void;
  children: ReactNode;
};

const Question = ({
  title,
  action,
  cancel,
  returnFocusTo,
  onConfirm,
  onCancel,
  children,
}: QuestionProps) => (
  <AlertDialog open onOpenChange={(open) => !open && onCancel()}>
    <AlertDialogContent
      onEscapeKeyDown={() => {}}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        returnFocusTo.current?.focus();
      }}
    >
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
      </AlertDialogHeader>
      <AlertDialogBody>{children}</AlertDialogBody>
      <AlertDialogFooter>
        <AlertDialogCancel>{cancel}</AlertDialogCancel>
        <AlertDialogAction
          onClick={(event) => {
            event.preventDefault();
            onConfirm();
          }}
        >
          {action}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

const ScoreCard = ({
  card: { label, home, away, winner },
  teams,
}: {
  card: ResultCard;
  teams: Teams;
}) => (
  <div className="grid grid-cols-[minmax(0,1fr)_72px_minmax(0,1fr)] items-center gap-1.5 rounded-lg bg-secondary px-2 py-3 text-center">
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
    <span className="text-sm text-muted-foreground">
      {label}
      {winner === null && <span className="block">進行中</span>}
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
