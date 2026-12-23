import {
  SettingEditor,
  SettingRow,
} from "@/components/game/settings/setting-row";
import { useState, type ReactNode } from "react";

type DraftProps<T> = {
  label: string;
  value: T;
  summary: string;
  onChange: (value: T) => void;
  isValid?: (value: T) => boolean;
  children: (value: T, setValue: (value: T) => void) => ReactNode;
};

export const DraftRow = <T,>(props: DraftProps<T>) => (
  <SettingRow label={props.label} value={props.summary || "未填寫"}>
    {({ close }) => (
      <DraftEditor
        {...props}
        onChange={(value) => {
          props.onChange(value);
          close();
        }}
      />
    )}
  </SettingRow>
);

const DraftEditor = <T,>({
  label,
  value,
  onChange,
  isValid,
  children,
}: Omit<DraftProps<T>, "summary">) => {
  const [draft, setDraft] = useState(value);

  return (
    <SettingEditor
      title={label}
      description={label}
      isValid={isValid?.(draft) ?? true}
      onSubmit={() => onChange(draft)}
    >
      {children(draft, setDraft)}
    </SettingEditor>
  );
};
