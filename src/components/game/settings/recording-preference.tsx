"use client";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/use-toast";
import { useCausePreselection } from "@/hooks/use-cause-preselection";
import { ERROR_PAGE_MESSAGES } from "@/lib/api/error-messages";
import { useId } from "react";

export const RecordingPreference = () => {
  const { toast } = useToast();
  const { isOn, isAccountKnown, save } = useCausePreselection();
  const id = useId();
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;

  const handleChange = (isNextOn: boolean) => {
    if (!save(isNextOn))
      toast({ ...ERROR_PAGE_MESSAGES.unexpected, variant: "error" });
  };

  return (
    <>
      <Item size="lg" render={<label htmlFor={id} />}>
        <ItemContent className="min-w-0">
          <ItemTitle id={titleId}>預選得失分動作</ItemTitle>
          <ItemDescription id={descriptionId} className="line-clamp-none">
            選好我方球員的動作後，先替你選好最常見的對方動作或失分原因。可以直接送出，也可以改選或取消選擇。
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          <Switch
            id={id}
            checked={isOn}
            disabled={!isAccountKnown}
            onCheckedChange={handleChange}
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
          />
        </ItemActions>
      </Item>
      <p className="px-3 text-subheadline text-muted-foreground">
        沒有改選時，會以預選項目存入紀錄，可能與實際情況不同，並影響統計。比賽中來不及逐球確認時再開啟。
      </p>
      <p className="px-3 text-subheadline text-muted-foreground">
        只套用在這台裝置上的你的帳號，不影響其他記錄者。
      </p>
    </>
  );
};
