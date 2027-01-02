import { useToast } from "@/components/ui/use-toast";
import { GameReason } from "@/entities/errors";
import { useGame } from "@/hooks/use-data";
import { useReportedSave, type SaveReports } from "@/hooks/use-reported-save";
import { apiClient, ApiClientError } from "@/lib/api/api-client";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";
import { resolveErrorDisplay } from "@/lib/api/error-toast";
import {
  withKnownEntries,
  type ResultChange,
} from "@/lib/features/game/helpers";
import type { GameView } from "@/lib/features/game/types";
import { useState } from "react";

const NOT_SAVED =
  "結果尚未儲存，你的選擇還保留著。連上網路後再按一次完成即可。";

const notSavedByButton = (button: string) =>
  `結果尚未儲存。連上網路後，請再按一次「${button}」。`;

export const useResultCommand = <Expected, Requested>({
  gameId,
  url,
  expectationOf,
  onSettled,
  ...reports
}: SaveReports & {
  gameId: string;
  url: string;
  expectationOf: (game: GameView) => Expected;
  onSettled: () => void;
}) => {
  const { savedGame, mutate } = useGame(gameId);
  const { toast } = useToast();
  const [expected, setExpected] = useState(
    () => savedGame && expectationOf(savedGame),
  );
  const [conflict, setConflict] = useState<{
    current: GameView;
    requested: Requested;
  } | null>(null);

  const report = useReportedSave({ ...reports, onSettled });

  const save = async (requested: Requested, button?: string) => {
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
      const reason = error instanceof ApiClientError ? error.reason : null;
      if (
        reason === GameReason.RESULT_CHANGED ||
        reason === GameReason.UNLISTED_SET
      ) {
        const current = await mutate();
        if (current) {
          setExpected(expectationOf(current));
          if (reason === GameReason.RESULT_CHANGED) {
            setConflict({ current, requested });
            return false;
          }
        }
      }
      const display = resolveErrorDisplay(error);
      toast({
        ...display,
        ...(display === ERROR_MESSAGES.CONNECTION_ERROR && {
          description: button ? notSavedByButton(button) : NOT_SAVED,
        }),
        variant: "error",
      });
      return false;
    }
  };

  const send = (requested: Requested, change: ResultChange, button?: string) =>
    report(change, () => save(requested, button));

  return { conflict, send, dismiss: () => setConflict(null) };
};
