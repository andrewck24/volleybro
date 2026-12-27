import { useToast } from "@/components/ui/use-toast";
import type { MatchInfoChange } from "@/entities/game";
import {
  applySavedMatchInfo,
  useGame,
  useUpdateGameSummaryInfo,
} from "@/hooks/use-data";
import { apiClient } from "@/lib/api/api-client";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";
import { showErrorToast } from "@/lib/api/error-toast";
import type { GameView } from "@/lib/features/game/types";

export const useSaveMatchInfo = (gameId: string, onSaved: () => void) => {
  const { mutate } = useGame(gameId);
  const updateSummary = useUpdateGameSummaryInfo();
  const { toast } = useToast();

  return async (change: MatchInfoChange) => {
    if (!navigator.onLine) {
      toast({ ...ERROR_MESSAGES.CONNECTION_ERROR, variant: "error" });
      return false;
    }

    let saved: GameView;
    try {
      saved = await apiClient<GameView>(`/api/games/${gameId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change),
      });
    } catch (error) {
      showErrorToast(error, toast);
      return false;
    }

    await Promise.all([
      mutate((known) => (known ? applySavedMatchInfo(known, saved) : saved), {
        revalidate: false,
      }),
      updateSummary(saved),
    ]);
    onSaved();
    return true;
  };
};
