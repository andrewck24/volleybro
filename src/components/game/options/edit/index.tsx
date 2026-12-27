"use client";
import { GameCourt } from "@/components/game/court";
import { GamePanel } from "@/components/game/panel";
import { getEntryProgress } from "@/components/game/panel/entry-progress";
import { useSubmitEntryDraft } from "@/components/game/panel/moves/oppo";
import { GamePreview } from "@/components/game/preview";
import { ResultQuestion } from "@/components/game/settings/setting-question";
import {
  DialogCloseButton,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EntryType, type EntryIdentity } from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import {
  applyEntry,
  describeResultChange,
  getTeamNames,
  type ResultChange,
} from "@/lib/features/game/helpers";
import type { RallyView } from "@/lib/features/game/types";
import { useAppSelector } from "@/lib/redux/hooks";
import { useState } from "react";

export const EntriesEdit = ({
  gameId,
  writing,
}: {
  gameId: string;
  writing: boolean;
}) => {
  const submitEntryDraft = useSubmitEntryDraft(gameId, "editing");
  const { game } = useGame(gameId);
  const setIndex = useAppSelector((state) => state.game.setIndex);
  const draft = useAppSelector((state) => state.game.editing.entryDraft);
  const [question, setQuestion] = useState<ResultChange | null>(null);
  const [cancelCount, setCancelCount] = useState(0);

  const askOrSubmit = () => {
    const change =
      game && getEntryProgress(draft).submittable
        ? describeResultChange(
            game,
            applyEntry(game, setIndex, {
              ...(draft as RallyView & EntryIdentity),
              type: EntryType.RALLY,
            } as RallyView & EntryIdentity),
          )
        : null;
    if (change) setQuestion(change);
    else void submitEntryDraft();
  };

  return (
    <>
      <DialogHeader leading={<DialogCloseButton disabled={writing} />}>
        <DialogTitle>編輯逐球紀錄</DialogTitle>
        <DialogDescription srOnly>逐球紀錄編輯頁面</DialogDescription>
      </DialogHeader>
      <div className="flex min-h-0 flex-1 flex-col gap-1">
        <GameCourt gameId={gameId} mode="editing" />
        <GamePanel gameId={gameId} mode="editing" className="pb-0" />
        <DialogFooter className="shrink-0 pt-0">
          <GamePreview
            key={cancelCount}
            gameId={gameId}
            mode="editing"
            onSubmit={askOrSubmit}
          />
        </DialogFooter>
      </div>
      {question && (
        <ResultQuestion
          change={question}
          teams={getTeamNames(game)}
          onCancel={() => {
            setQuestion(null);
            setCancelCount((count) => count + 1);
          }}
          onConfirm={() => {
            setQuestion(null);
            void submitEntryDraft();
          }}
        />
      )}
    </>
  );
};
