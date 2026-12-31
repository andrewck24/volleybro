"use client";
import {
  Dialog,
  DialogContent,
  type DialogRootChangeDetails,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item";
import { useEditorViewport } from "@/hooks/use-editor-viewport";
import type { SavedHandler } from "@/hooks/use-reported-save";
import { cn } from "@/lib/utils";
import { useState, type ReactNode } from "react";
import { RiArrowRightSLine } from "react-icons/ri";

type EditorControls = {
  isSaving: boolean;
  setIsSaving: (isSaving: boolean) => void;
  reportSaved: SavedHandler;
  close: () => void;
};

export const SettingRow = ({
  label,
  value,
  onOpen,
  onCloseRequest,
  onSaved,
  fitVisibleViewport = false,
  isDestructive = false,
  children,
}: {
  label: string;
  value: ReactNode;
  onOpen?: () => void;
  onCloseRequest?: () => boolean;
  onSaved?: SavedHandler;
  fitVisibleViewport?: boolean;
  isDestructive?: boolean;
  children: (controls: EditorControls) => ReactNode;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const { popup, viewport } = useEditorViewport(isOpen && fitVisibleViewport);

  const handleOpenChange = (
    open: boolean,
    details: DialogRootChangeDetails,
  ) => {
    if (isSaving || (!open && onCloseRequest?.() === false)) {
      details.cancel();
      return;
    }
    if (open) onOpen?.();
    setIsOpen(open);
  };

  const close = () => setIsOpen(false);

  const reportSaved: SavedHandler = (change) => {
    const outcome = onSaved?.(change);
    if (outcome !== "leaving") close();
    return outcome;
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Item size="lg" render={<button type="button" />}>
            {typeof value === "string" ? (
              <ItemContent className="gap-0">
                <ItemTitle
                  className={cn(isDestructive && "text-destructive-text")}
                >
                  {label}
                </ItemTitle>
                <ItemDescription>{value}</ItemDescription>
              </ItemContent>
            ) : (
              <ItemContent className="min-w-0 gap-0">
                <span className="sr-only">{label}</span>
                {value}
              </ItemContent>
            )}
            <ItemActions>
              <RiArrowRightSLine
                aria-hidden
                className="size-6 text-muted-foreground"
              />
            </ItemActions>
          </Item>
        }
      />
      <DialogContent
        ref={popup}
        size="lg"
        className={
          fitVisibleViewport
            ? "[&_[data-slot=DialogHeader]]:gap-1 [&_[data-slot=DialogHeader]_button]:px-1"
            : undefined
        }
        style={viewport && { ...viewport, transitionProperty: "none" }}
      >
        {children({ isSaving, setIsSaving, reportSaved, close })}
      </DialogContent>
    </Dialog>
  );
};

export const SavedStatus = ({ isSaved }: { isSaved: boolean }) => (
  <span
    role="status"
    className="min-w-control text-right text-subheadline whitespace-nowrap text-muted-foreground"
  >
    {isSaved && "已儲存"}
  </span>
);
