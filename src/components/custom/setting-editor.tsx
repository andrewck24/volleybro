"use client";
import { Button } from "@/components/ui/button";
import {
  DialogBody,
  DialogClose,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useEffect,
  useRef,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";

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
