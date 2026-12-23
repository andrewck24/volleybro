"use client";
import { Choice, ChoiceGroup } from "@/components/game/settings/choice-group";
import { Button } from "@/components/ui/button";
import type { MatchWinner } from "@/entities/game";
import type { TeamNames } from "@/lib/features/game/helpers";
import { cn } from "@/lib/utils";
import { RiArrowGoBackLine } from "react-icons/ri";

export const WINNER_LABELS: Record<MatchWinner, string> = {
  home: "獲勝",
  draw: "和局",
  away: "落敗",
};

const BORDERS: Record<MatchWinner, string> = {
  home: "border-primary",
  away: "border-destructive",
  draw: "border-muted-foreground",
};

export const headlineOf = (winner: MatchWinner, teams: TeamNames) =>
  winner === "draw" ? "和局" : `${teams[winner]} 獲勝`;

export const ResultBox = ({
  label,
  winner,
  teams,
  isPreview,
}: {
  label: string;
  winner: MatchWinner | null;
  teams: TeamNames;
  isPreview: boolean;
}) => (
  <div
    role="status"
    className={cn(
      "flex flex-col items-center gap-1 rounded-lg border-2 bg-secondary px-3 py-4 text-center",
      winner ? BORDERS[winner] : "border-border",
      isPreview && "border-dashed",
    )}
  >
    <span className="text-subheadline text-muted-foreground">{label}</span>
    {isPreview && (
      <span className="text-subheadline font-semibold">預覽，尚未儲存</span>
    )}
    <strong className="max-w-full text-xl break-words">
      {winner ? headlineOf(winner, teams) : "請選擇勝負"}
    </strong>
  </div>
);

export const WinnerChoices = <W extends MatchWinner>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly W[];
  value: W | null;
  onChange: (winner: W) => void;
}) => (
  <ChoiceGroup
    aria-label={label}
    className={cn(options.length === 3 && "grid-cols-3")}
  >
    {options.map((option) => (
      <Choice
        key={option}
        isChosen={value === option}
        onClick={() => onChange(option)}
      >
        {WINNER_LABELS[option]}
      </Choice>
    ))}
  </ChoiceGroup>
);

export const UndoButton = ({
  label,
  hint,
  onClick,
}: {
  label: string;
  hint: string;
  onClick: () => void;
}) => (
  <div className="flex flex-col gap-2">
    <Button type="button" variant="outline" size="lg" onClick={onClick}>
      <RiArrowGoBackLine aria-hidden />
      {label}
    </Button>
    <p className="text-subheadline text-muted-foreground">{hint}</p>
  </div>
);
