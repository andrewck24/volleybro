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

export const DraftQuestion = ({
  open,
  title,
  description,
  action,
  canCloseWithEscape,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  action: string;
  canCloseWithEscape?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) => (
  <AlertDialog
    open={open}
    canCloseWithEscape={canCloseWithEscape}
    onOpenChange={(open) => !open && onCancel()}
  >
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle className="text-left">{title}</AlertDialogTitle>
      </AlertDialogHeader>
      <AlertDialogBody>
        <AlertDialogDescription>{description}</AlertDialogDescription>
      </AlertDialogBody>
      <AlertDialogFooter>
        <AlertDialogCancel>繼續編輯</AlertDialogCancel>
        <Button type="button" variant="outline-destructive" onClick={onConfirm}>
          {action}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);
