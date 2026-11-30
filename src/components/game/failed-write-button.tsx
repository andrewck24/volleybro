import { cn } from "@/lib/utils";

export const FailedWriteButton = ({
  label,
  onClick,
  disabledTitle,
  passThroughPointerEvents = false,
}: {
  label: string;
  onClick?: () => void;
  disabledTitle?: string;
  passThroughPointerEvents?: boolean;
}) => (
  <span
    className={cn(
      "absolute inset-0 flex items-center justify-end pr-1.5",
      passThroughPointerEvents && "pointer-events-none",
    )}
  >
    <button
      type="button"
      disabled={!onClick}
      title={onClick ? undefined : disabledTitle}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      className={cn(
        "touch-target rounded px-2 py-0.5 text-xs text-error-text ring-1 ring-error/50 disabled:opacity-50",
        passThroughPointerEvents && "pointer-events-auto",
      )}
    >
      {label}
    </button>
  </span>
);
