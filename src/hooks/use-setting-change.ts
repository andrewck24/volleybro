import { useToast } from "@/components/ui/use-toast";
import { useGame } from "@/hooks/use-data";
import { apiClient, ApiClientError } from "@/lib/api/api-client";
import { showErrorToast } from "@/lib/api/error-toast";
import {
  describeResultChange,
  withKnownEntries,
  type ResultChange,
} from "@/lib/features/game/helpers";
import type { GameView } from "@/lib/features/game/types";
import { useState } from "react";

type Question<T> =
  | { kind: "result"; requested: T; change: ResultChange }
  | { kind: "conflict"; requested: T; current: T };

export const useSettingChange = <T>({
  gameId,
  url,
  stored,
  conflictReason,
  apply,
  onSavingChange,
  onSaved,
}: {
  gameId: string;
  url: string;
  stored: T | null;
  conflictReason: string;
  apply: (game: GameView, value: T) => GameView;
  onSavingChange: (isSaving: boolean) => void;
  onSaved: () => void;
}) => {
  const { game, mutate } = useGame(gameId);
  const { toast } = useToast();
  const [expected, setExpected] = useState(stored);
  const [question, setQuestion] = useState<Question<T> | null>(null);

  const send = async (requested: T) => {
    onSavingChange(true);
    try {
      const saved = await apiClient<GameView>(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expected, requested }),
      });
      void mutate((known) => withKnownEntries(saved, known), {
        revalidate: false,
      });
      onSaved();
    } catch (error) {
      if (error instanceof ApiClientError && error.reason === conflictReason) {
        const current = error.current as T;
        void mutate((known) => known && apply(known, current), {
          revalidate: false,
        });
        setExpected(current);
        setQuestion({ kind: "conflict", requested, current });
        return;
      }
      showErrorToast(error, toast);
    } finally {
      onSavingChange(false);
    }
  };

  const submit = (requested: T) => {
    const change = game && describeResultChange(game, apply(game, requested));
    if (change) setQuestion({ kind: "result", requested, change });
    else void send(requested);
  };

  return { question, submit, send, dismiss: () => setQuestion(null) };
};
