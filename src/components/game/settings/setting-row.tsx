"use client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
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
  children,
}: {
  label: string;
  value: string;
  children: (controls: EditorControls) => ReactNode;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleOpenChange = (open: boolean) => {
    if (!isSaving) setIsOpen(open);
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Item asChild size="lg">
          <button type="button">
            <ItemContent className="gap-0">
              <ItemTitle>{label}</ItemTitle>
              <ItemDescription>{value}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <RiArrowRightSLine className="size-6 text-muted-foreground" />
            </ItemActions>
          </button>
        </Item>
      </DialogTrigger>
      <DialogContent size="lg">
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
  const wasSavingRef = useRef(isSaving);

  useEffect(() => {
    const button = submitRef?.current;
    const hasLostFocus = button && document.activeElement?.contains(button);
    if (wasSavingRef.current && !isSaving && hasLostFocus) button.focus();
    wasSavingRef.current = isSaving;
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
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              disabled={isSaving}
              className="px-2 text-base"
            >
              取消
            </Button>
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
      <DialogBody>{children}</DialogBody>
    </form>
  );
};

export const SavedStatus = ({ isSaved }: { isSaved: boolean }) => (
  <span
    role="status"
    className="min-w-(--control-size) text-right text-subheadline whitespace-nowrap text-muted-foreground"
  >
    {isSaved && "已儲存"}
  </span>
);
