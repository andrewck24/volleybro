"use client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogBody,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { suppressLeaveWarning } from "@/hooks/use-leave-page-warning";
import { useState } from "react";
import { RiExpandDiagonalLine } from "react-icons/ri";

const FLAT_PAGE_CARD =
  "[&_[data-slot=DialogBody]>[data-slot=Card]]:rounded-none [&_[data-slot=DialogBody]>[data-slot=Card]]:bg-transparent [&_[data-slot=DialogBody]>[data-slot=Card]]:p-0";

interface EditDialogContainerProps {
  title: string;
  fullPageHref: string;
  isDirty: boolean;
  clearDraft: () => void;
  onClose: () => void;
  children: React.ReactNode;
}

export function EditDialogContainer({
  title,
  fullPageHref,
  isDirty,
  clearDraft,
  onClose,
  children,
}: EditDialogContainerProps) {
  const [showDiscard, setShowDiscard] = useState(false);

  const handleClose = () => {
    if (isDirty) {
      setShowDiscard(true);
    } else {
      onClose();
    }
  };

  const handleDiscard = () => {
    clearDraft();
    setShowDiscard(false);
    onClose();
  };

  return (
    <>
      <Dialog
        open
        onOpenChange={(open, details) => {
          if (open) return;
          if (isDirty) details.cancel();
          handleClose();
        }}
      >
        <DialogContent size="lg" className={FLAT_PAGE_CARD}>
          <DialogHeader
            trailing={
              <Button
                type="button"
                variant="glass"
                size="icon"
                aria-label="全頁模式"
                onClick={() => {
                  suppressLeaveWarning();
                  window.location.assign(fullPageHref);
                }}
              >
                <RiExpandDiagonalLine />
              </Button>
            }
          >
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription srOnly>{title}表單</DialogDescription>
          </DialogHeader>
          {children}
        </DialogContent>
      </Dialog>

      <AlertDialog open={showDiscard} onOpenChange={setShowDiscard}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>放棄變更？</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              您有未儲存的變更，關閉後將會遺失。
            </AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogCancel>繼續編輯</AlertDialogCancel>
            <AlertDialogAction
              variant="outline-destructive"
              onClick={handleDiscard}
            >
              放棄變更
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
