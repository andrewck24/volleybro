import { useToast } from "@/components/ui/use-toast";
import { isManuallyEnded } from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import { useReportedSave, type SaveReports } from "@/hooks/use-reported-save";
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
  ...reports
}: SaveReports & {
  gameId: string;
  url: string;
  stored: T | null;
  conflictReason: string;
  apply: (game: GameView, value: T) => GameView;
}) => {
  const { game, mutate } = useGame(gameId);
  const { toast } = useToast();
  const [expected, setExpected] = useState(stored);
  const [question, setQuestion] = useState<Question<T> | null>(null);

  const settle = () =>
    setQuestion((asked) => (asked?.kind === "result" ? null : asked));
  const report = useReportedSave({ ...reports, onSettled: settle });

  const save = async (requested: T) => {
    try {
      const saved = await apiClient<GameView>(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expected, requested }),
      });
      void mutate((known) => withKnownEntries(saved, known), {
        revalidate: false,
      });
      return true;
    } catch (error) {
      if (error instanceof ApiClientError && error.reason === conflictReason) {
        const current = error.current as T;
        void mutate((known) => known && apply(known, current), {
          revalidate:
            isManuallyEnded(game?.result) ||
            game?.sets.some(({ result }) => isManuallyEnded(result)),
        });
        setExpected(current);
        setQuestion({ kind: "conflict", requested, current });
        return false;
      }
      showErrorToast(error, toast);
      return false;
    }
  };

  const send = (requested: T, change: ResultChange | null) =>
    report(change, () => save(requested));

  const submit = (requested: T) => {
    const change = game && describeResultChange(game, apply(game, requested));
    if (change) setQuestion({ kind: "result", requested, change });
    else void send(requested, null);
  };

  return { question, submit, send, dismiss: () => setQuestion(null) };
};
