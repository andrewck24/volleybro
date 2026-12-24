import { DraftQuestion } from "@/components/game/new/draft-question";
import {
  SettingEditor,
  SettingRow,
} from "@/components/game/settings/setting-row";
import { useState, type ReactNode } from "react";

type DraftProps<T> = {
  label: string;
  rowLabel?: string;
  value: T;
  summary: string;
  onChange: (value: T) => void;
  isValid?: (value: T) => boolean;
  isChanged?: (value: T, draft: T) => boolean;
  children: (value: T, setValue: (value: T) => void) => ReactNode;
};

export const DraftRow = <T,>({
  label,
  rowLabel = label,
  value,
  summary,
  onChange,
  isValid,
  isChanged = (value, draft) => JSON.stringify(value) !== JSON.stringify(draft),
  children,
}: DraftProps<T>) => {
  const [draft, setDraft] = useState(value);
  const [isAsking, setIsAsking] = useState(false);

  const handleCloseRequest = () => {
    if (!isChanged(value, draft)) return true;
    setIsAsking(true);
    return false;
  };

  return (
    <SettingRow
      label={rowLabel}
      value={summary || "未填寫"}
      onOpen={() => setDraft(value)}
      onCloseRequest={handleCloseRequest}
      fitVisibleViewport
    >
      {({ close }) => (
        <>
          <SettingEditor
            title={label}
            description={label}
            isValid={isValid?.(draft) ?? true}
            onSubmit={() => {
              onChange(draft);
              close();
            }}
          >
            {children(draft, setDraft)}
          </SettingEditor>
          <DraftQuestion
            open={isAsking}
            title="要捨棄這次修改嗎？"
            description="這次修改尚未加入比賽。"
            action="捨棄修改"
            canCloseWithEscape
            onCancel={() => setIsAsking(false)}
            onConfirm={() => {
              setIsAsking(false);
              close();
            }}
          />
        </>
      )}
    </SettingRow>
  );
};
