"use client";
import { NewSetQuestionDialog } from "@/components/game/new-set-question";
import { ReasonedButton } from "@/components/game/reasoned-button";
import {
  newSetQuestion,
  type NewSetQuestion,
} from "@/lib/features/game/helpers/result-command.helper";
import type { GameView } from "@/lib/features/game/types";
import { useState, type ComponentProps } from "react";

export const NewSetButton = ({
  game,
  onStart,
  ...props
}: Omit<ComponentProps<typeof ReasonedButton>, "onClick"> & {
  game: GameView | undefined;
  onStart: () => void;
}) => {
  const [question, setQuestion] = useState<NewSetQuestion | null>(null);

  const handleClick = () => {
    const asked = game ? newSetQuestion(game) : null;
    if (asked) setQuestion(asked);
    else onStart();
  };

  return (
    <>
      <ReasonedButton size="lg" {...props} onClick={handleClick} />
      <NewSetQuestionDialog
        question={question}
        onCancel={() => setQuestion(null)}
        onConfirm={() => {
          setQuestion(null);
          onStart();
        }}
      />
    </>
  );
};
