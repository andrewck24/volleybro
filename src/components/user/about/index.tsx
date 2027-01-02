import { Logo } from "@/components/custom/logo";
import { Card } from "@/components/ui/card";
import { Item, ItemContent, ItemTitle } from "@/components/ui/item";
import { FEEDBACK_URL } from "@/lib/links";

export function About({ version }: { version: string }) {
  return (
    <Card className="w-full">
      <Logo className="py-8" />
      <Item>
        <ItemContent>
          <ItemTitle>版本</ItemTitle>
        </ItemContent>
        <span>{version}</span>
      </Item>
      <Item
        render={
          <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer" />
        }
      >
        <ItemContent>
          <ItemTitle>意見回饋</ItemTitle>
        </ItemContent>
      </Item>
    </Card>
  );
}
