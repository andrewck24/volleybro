"use client";
import { substituteLimit } from "@/lib/features/team/lineup";
import { PanelContent } from "@/components/custom/panel";
import { NewSetQuestionDialog } from "@/components/game/new-set-question";
import {
  LiberoReplaceDialog,
  LiberoReplaceTrigger,
} from "@/components/team/lineup/panel/options/libero-replace";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogFooter } from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormRadioGroup,
  FormRadioItem,
} from "@/components/ui/form";
import {
  Item,
  ItemAvatar,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { useToast } from "@/components/ui/use-toast";
import { GameReason } from "@/entities/errors";
import { newSetConfirmation, type NewSetConfirmation } from "@/entities/game";
import { useGame } from "@/hooks/use-data";
import { afterBackConfirmation } from "@/hooks/use-back-confirmation";
import { apiClient, ApiClientError } from "@/lib/api/api-client";
import { showErrorToast } from "@/lib/api/error-toast";
import { fromLineupDraft, withKnownEntries } from "@/lib/features/game/helpers";
import {
  newSetQuestion,
  type NewSetQuestion,
} from "@/lib/features/game/helpers/result-command.helper";
import {
  type GamePlayerView,
  type GameView,
  type SetOptionsFormValues,
} from "@/lib/features/game/types";
import { useReplacePosition } from "@/lib/features/team/hooks/use-replace-position";
import { useAppSelector } from "@/lib/redux/hooks";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";
import { RiArrowRightLine, RiSaveLine, RiUserLine } from "react-icons/ri";

export const Options = ({
  form,
  gameId,
  setIndex,
  newSetTargetScore,
  replaceOnStart,
  targetScoreRow,
  confirmed,
  onConfirmedChange,
  onSavingChange,
}: {
  form: UseFormReturn<SetOptionsFormValues>;
  gameId: string;
  setIndex: number;
  newSetTargetScore: number | null;
  replaceOnStart: boolean;
  targetScoreRow: ReactNode;
  confirmed: NewSetConfirmation | undefined;
  onConfirmedChange: (confirmed: NewSetConfirmation) => void;
  onSavingChange?: (isSaving: boolean) => void;
}) => {
  const isNewSet = newSetTargetScore !== null;
  const router = useRouter();
  const { toast } = useToast();
  const { lineups } = useAppSelector((state) => state.lineup);
  const { hasPairedReplacePosition } = useReplacePosition();
  const { game, mutate } = useGame(gameId);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [liberoDialogOpen, setLiberoDialogOpen] = useState(false);
  const members = game?.teams.home.players ?? [];
  const [changed, setChanged] = useState<{
    data: SetOptionsFormValues;
    question: NewSetQuestion;
  } | null>(null);

  const onSubmit = async (data: SetOptionsFormValues) => {
    setIsSubmitting(true);
    onSavingChange?.(true);
    try {
      const result = await apiClient<GameView>(
        `/api/games/${gameId}/sets?si=${setIndex}`,
        {
          method: isNewSet ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lineup: lineups[0] && fromLineupDraft(lineups[0]),
            options: data,
            ...(isNewSet && {
              targetScore: newSetTargetScore,
              confirmed,
            }),
          }),
        },
      );
      void mutate((known) => withKnownEntries(result, known), {
        revalidate: false,
      });
      if (!isNewSet) toast({ title: "成功", description: "本局設定已儲存" });
      if (isNewSet) {
        const destination = `/game/${gameId}/sets/${setIndex}/entry`;
        afterBackConfirmation(() =>
          replaceOnStart
            ? router.replace(destination)
            : router.push(destination),
        );
      }
    } catch (error) {
      if (
        error instanceof ApiClientError &&
        error.reason === GameReason.RESULT_CHANGED
      ) {
        const fresh = await mutate();
        const question = fresh && newSetQuestion(fresh);
        if (question) {
          onConfirmedChange(newSetConfirmation(fresh));
          setChanged({ data, question });
          return;
        }
      }
      showErrorToast(error, toast);
    } finally {
      setIsSubmitting(false);
      onSavingChange?.(false);
    }
  };

  return (
    <PanelContent className="min-h-0">
      <Card className="size-full min-h-0 p-0">
        <Dialog open={liberoDialogOpen} onOpenChange={setLiberoDialogOpen}>
          <Form
            form={form}
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex min-h-0 w-full flex-1 flex-col gap-2"
          >
            <div className="-mx-1 flex flex-1 scroll-py-1 flex-col items-center justify-start gap-2 overflow-y-scroll px-1">
              <ItemGroup className="w-full">{targetScoreRow}</ItemGroup>
              <ServingTeam form={form} />
              <LiberoReplaceTrigger />
              <SubstitutesList members={members} />
            </div>
            <DialogFooter className="px-0">
              <ActionButton
                isNewSet={isNewSet}
                disabled={!hasPairedReplacePosition}
                loading={isSubmitting}
              />
            </DialogFooter>
          </Form>
          <LiberoReplaceDialog onSuccess={() => setLiberoDialogOpen(false)} />
          <NewSetQuestionDialog
            question={changed?.question ?? null}
            onCancel={() => setChanged(null)}
            onConfirm={() => {
              setChanged(null);
              void onSubmit(changed!.data);
            }}
          />
        </Dialog>
      </Card>
    </PanelContent>
  );
};

const ServingTeam = ({
  form,
}: {
  form: UseFormReturn<SetOptionsFormValues>;
}) => {
  return (
    <section className="flex w-full flex-col items-center justify-center gap-2 pb-2">
      <CardHeader className="w-full">
        <CardTitle>本局發球權</CardTitle>
      </CardHeader>
      <FormField
        control={form.control}
        name="serve"
        render={({ field }) => (
          <FormItem className="w-full">
            <FormControl>
              <FormRadioGroup className="grid-cols-2" {...field}>
                <FormRadioItem value="home">我方先發球</FormRadioItem>
                <FormRadioItem value="away">對方先發球</FormRadioItem>
              </FormRadioGroup>
            </FormControl>
          </FormItem>
        )}
      />
    </section>
  );
};

const SubstitutesList = ({ members }: { members: GamePlayerView[] }) => {
  const { lineups } = useAppSelector((state) => state.lineup);
  const liberoCount = lineups[0]?.liberos.length ?? 0;
  const substituteCount = lineups[0]?.substitutes.length;
  const limit = substituteLimit(liberoCount);

  return (
    <section className="flex w-full flex-col items-center justify-center gap-2 pb-2">
      <CardHeader className="w-full">
        <CardTitle>
          替補名單 ({substituteCount}/{limit})
        </CardTitle>
      </CardHeader>
      <ItemGroup className="w-full">
        {lineups[0]?.substitutes &&
          lineups[0].substitutes.map((player) => {
            const member = members?.find((m) => m.id === player.id);
            if (!member) return null;
            return (
              <Item key={member.id}>
                <ItemMedia variant="image">
                  <ItemAvatar alt={member?.name} fallback={<RiUserLine />} />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle className="h-6">{member?.name}</ItemTitle>
                  <ItemDescription className="h-6">
                    {member?.number != null && `#${member.number}`}
                  </ItemDescription>
                </ItemContent>
              </Item>
            );
          })}
      </ItemGroup>
    </section>
  );
};

const ActionButton = ({
  isNewSet,
  disabled,
  loading,
}: {
  isNewSet: boolean;
  disabled: boolean;
  loading: boolean;
}) => {
  return (
    <Button
      type="submit"
      size="lg"
      disabled={disabled}
      loading={loading}
      loadingText={isNewSet ? "開始中" : "儲存中"}
    >
      {isNewSet ? (
        <>
          開始新一局
          <RiArrowRightLine />
        </>
      ) : (
        <>
          <RiSaveLine />
          儲存設定
        </>
      )}
    </Button>
  );
};
