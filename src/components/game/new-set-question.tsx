"use client";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { NewSetQuestion } from "@/lib/features/game/helpers/result-command.helper";

export const NewSetQuestionDialog = ({
  question,
  onConfirm,
  onCancel,
}: {
  question: NewSetQuestion | null;
  onConfirm: () => void;
  onCancel: () => void;
}) => {
  if (!question) return null;

  return (
    <AlertDialog
      open
      canCloseWithEscape
      onOpenChange={(open) => !open && onCancel()}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {question.title.split(/(\d+：\d+)/).map((part, i) =>
              i % 2 ? (
                <span key={i} className="whitespace-nowrap">
                  {part}
                </span>
              ) : (
                part
              ),
            )}
          </AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogBody>
          <AlertDialogDescription className="text-subheadline">
            {question.description}
          </AlertDialogDescription>
        </AlertDialogBody>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <Button onClick={onConfirm}>{question.action}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
