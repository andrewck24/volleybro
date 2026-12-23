import { useToast } from "@/components/ui/use-toast";
import { GameReason } from "@/entities/errors";
import { useGame } from "@/hooks/use-data";
import { apiClient, ApiClientError } from "@/lib/api/api-client";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";
import { resolveErrorDisplay } from "@/lib/api/error-toast";
import { withKnownEntries } from "@/lib/features/game/helpers";
import type { GameView } from "@/lib/features/game/types";
import { useState } from "react";

const NOT_SAVED =
  "結果尚未儲存，你的選擇還保留著。連上網路後再按一次完成即可。";

export const useResultCommand = <Expected, Requested>({
  gameId,
  url,
  expectationOf,
  onSavingChange,
  onSaved,
}: {
  gameId: string;
  url: string;
  expectationOf: (game: GameView) => Expected;
  onSavingChange: (isSaving: boolean) => void;
  onSaved: () => void;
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

  const send = async (requested: Requested) => {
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
      if (
        error instanceof ApiClientError &&
        error.reason === GameReason.RESULT_CHANGED
      ) {
        const current = await mutate();
        if (current) {
          setExpected(expectationOf(current));
          setConflict({ current, requested });
          return;
        }
      }
      const display = resolveErrorDisplay(error);
      toast({
        ...display,
        ...(display === ERROR_MESSAGES.CONNECTION_ERROR && {
          description: NOT_SAVED,
        }),
        variant: "error",
      });
    } finally {
      onSavingChange(false);
    }
  };

  return { conflict, send, dismiss: () => setConflict(null) };
};
