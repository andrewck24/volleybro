import { Item, ItemContent, ItemMedia, ItemTitle } from "@/components/ui/item";
import { cn } from "@/lib/utils";

export const PickerRow = ({
  code,
  label,
  icon,
  pressed,
  disabled,
  describedBy,
  truncate,
  onClick,
}: {
  code?: React.ReactNode;
  label: React.ReactNode;
  icon?: React.ReactNode;
  pressed?: boolean;
  disabled?: boolean;
  describedBy?: string;
  truncate?: boolean;
  onClick: () => void;
}) => (
  <Item
    variant="outline"
    render={
      <button
        type="button"
        aria-pressed={pressed}
        disabled={disabled}
        aria-describedby={describedBy}
        onClick={onClick}
      />
    }
  >
    {icon && <ItemMedia>{icon}</ItemMedia>}
    <ItemMedia className="basis-8 justify-end text-xl font-semibold">
      {code || " "}
    </ItemMedia>
    <ItemContent className={truncate ? "min-w-[min(6rem,100%)]" : "min-w-0"}>
      <ItemTitle className={cn("text-xl", truncate && "block w-full truncate")}>
        {label}
      </ItemTitle>
    </ItemContent>
  </Item>
);
