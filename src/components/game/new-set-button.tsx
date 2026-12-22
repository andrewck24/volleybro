"use client";
import { ReasonedButton } from "@/components/game/reasoned-button";
import { newSetRefusal } from "@/entities/game";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";
import type { GameView } from "@/lib/features/game/types";
import type { ComponentProps } from "react";

export const NewSetButton = ({
  game,
  ...props
}: Omit<ComponentProps<typeof ReasonedButton>, "disabledReason"> & {
  game: GameView | undefined;
}) => {
  const refusal = game && newSetRefusal(game);
  return (
    <ReasonedButton
      size="lg"
      disabledReason={refusal ? ERROR_MESSAGES[refusal].title : undefined}
      {...props}
    />
  );
};
