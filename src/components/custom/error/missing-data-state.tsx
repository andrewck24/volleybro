import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  useInlineReadErrors,
  useShownReadErrorKind,
} from "@/hooks/use-inline-read-errors";
import { ERROR_PAGE_MESSAGES } from "@/lib/api/error-messages";
import { RiFileCloseLine } from "react-icons/ri";

export function MissingDataState({ errors }: { errors: unknown[] }) {
  useInlineReadErrors(errors);
  useShownReadErrorKind("dataNotFound");
  const { title, description } = ERROR_PAGE_MESSAGES.dataNotFound;

  return (
    <Empty>
      <EmptyHeader role="alert">
        <EmptyMedia variant="icon">
          <RiFileCloseLine />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
