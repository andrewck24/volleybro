import { SettingEditor } from "@/components/custom/setting-editor";
import { DraftQuestion } from "@/components/game/new/draft-question";
import { SettingRow } from "@/components/game/settings/setting-row";
import { useState, type ReactNode } from "react";

type DraftProps<T> = {
  label: string;
  value: T;
  summary: ReactNode;
  onChange?: (value: T) => void;
  onSave?: (value: T, initial: T) => Promise<boolean>;
  isValid?: (value: T) => boolean;
  isChanged?: (value: T, draft: T) => boolean;
  children: (value: T, setValue: (value: T) => void) => ReactNode;
};

export const DraftRow = <T,>({
  label,
  value,
  summary,
  onChange,
  onSave,
  isValid,
  isChanged = (value, draft) => JSON.stringify(value) !== JSON.stringify(draft),
  children,
}: DraftProps<T>) => {
  const [initial, setInitial] = useState(value);
  const [draft, setDraft] = useState(value);
  const [isAsking, setIsAsking] = useState(false);

  const handleCloseRequest = () => {
    if (!isChanged(onSave ? initial : value, draft)) return true;
    setIsAsking(true);
    return false;
  };

  return (
    <SettingRow
      label={label}
      value={summary || "未填寫"}
      onOpen={() => {
        setInitial(value);
        setDraft(value);
      }}
      onCloseRequest={handleCloseRequest}
      fitVisibleViewport
    >
      {({ close, isSaving, setIsSaving }) => (
        <>
          <SettingEditor
            title={label}
            description={label}
            isValid={isValid?.(draft) ?? true}
            isSaving={isSaving}
            onSubmit={async () => {
              if (!onSave) {
                onChange?.(draft);
                close();
                return;
              }
              setIsSaving(true);
              try {
                if (await onSave(draft, initial)) close();
              } finally {
                setIsSaving(false);
              }
            }}
          >
            {children(draft, setDraft)}
          </SettingEditor>
          <DraftQuestion
            open={isAsking}
            title="要捨棄這次修改嗎？"
            description={
              onSave ? "這次修改尚未儲存。" : "這次修改尚未加入比賽。"
            }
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
