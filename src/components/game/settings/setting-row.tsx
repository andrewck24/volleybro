"use client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  type DialogRootChangeDetails,
  DialogTitle,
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
import { cn } from "@/lib/utils";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { RiArrowRightSLine } from "react-icons/ri";

export type EditorControls = {
  isSaving: boolean;
  setIsSaving: (isSaving: boolean) => void;
  close: () => void;
};

export const SettingRow = ({
  label,
  value,
  onOpen,
  onCloseRequest,
  fitVisibleViewport = false,
  isDestructive = false,
  children,
}: {
  label: string;
  value: ReactNode;
  onOpen?: () => void;
  onCloseRequest?: () => boolean;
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
        {children({ isSaving, setIsSaving, close: () => setIsOpen(false) })}
      </DialogContent>
    </Dialog>
  );
};

export const SettingEditor = ({
  title,
  description,
  isValid,
  isSaving = false,
  submitRef,
  onSubmit,
  children,
}: {
  title: string;
  description: string;
  isValid: boolean;
  isSaving?: boolean;
  submitRef?: RefObject<HTMLButtonElement | null>;
  onSubmit: () => void;
  children: ReactNode;
}) => {
  const fieldsRef = useRef<HTMLFieldSetElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const button = submitRef?.current;
    const focused = document.activeElement;
    if (!button) return;
    if (isSaving) {
      const isInField =
        focused instanceof HTMLElement && fieldsRef.current?.contains(focused);
      returnFocusRef.current = isInField ? focused : button;
      button.closest<HTMLElement>("[role=dialog]")?.focus();
      return;
    }
    const isClosing = button.closest("[data-closed]") !== null;
    if (!isClosing && focused?.contains(button))
      returnFocusRef.current?.focus();
    returnFocusRef.current = null;
  }, [isSaving, submitRef]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (isValid && !isSaving) onSubmit();
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="flex min-h-0 flex-1 flex-col"
    >
      <DialogHeader
        leading={
          <DialogClose
            disabled={isSaving}
            render={<Button variant="ghost" className="px-2 text-base" />}
          >
            取消
          </DialogClose>
        }
        trailing={
          <Button
            ref={submitRef}
            type="submit"
            variant="ghost"
            disabled={!isValid}
            loading={isSaving}
            className="px-2 text-base font-semibold text-primary-text"
          >
            完成
          </Button>
        }
      >
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription srOnly>{description}</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <fieldset ref={fieldsRef} disabled={isSaving} className="contents">
          {children}
        </fieldset>
      </DialogBody>
    </form>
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
