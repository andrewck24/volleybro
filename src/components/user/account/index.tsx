"use client";

import { ErrorPage } from "@/components/custom/error/error-page";
import { ReadErrorPage } from "@/components/custom/error/read-error-page";
import { SettingEditor } from "@/components/custom/setting-editor";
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
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  type DialogRootChangeDetails,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemAvatar,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item";
import { useUser } from "@/hooks/use-data";
import { useActiveTeamSignInMarker } from "@/hooks/use-active-team-preference";
import { useEditorViewport } from "@/hooks/use-editor-viewport";
import { usePageWindow } from "@/hooks/use-page-window";
import { ERROR_MESSAGES, type ErrorMessage } from "@/lib/api/error-messages";
import { apiClient } from "@/lib/api/api-client";
import { resolveErrorDisplay } from "@/lib/api/error-toast";
import { localStorageActiveTeamPreference } from "@/lib/features/team/active-team-preference-storage";
import { personName } from "@/shared/person-name";
import { useId, useRef, useState } from "react";
import { RiUserLine } from "react-icons/ri";

export function Account({ userId }: { userId: string }) {
  const { user, signInMarker, error: readError, mutate } = useUser();
  const window = usePageWindow();
  const activeMarker = useActiveTeamSignInMarker();
  const isStale =
    typeof signInMarker === "string" &&
    typeof activeMarker === "string" &&
    signInMarker !== activeMarker;
  const isConfirmed =
    typeof signInMarker === "string" && signInMarker === activeMarker;
  const id = useId();
  const submitRef = useRef<HTMLButtonElement>(null);
  const rowRef = useRef<HTMLButtonElement>(null);
  const { popup, viewport } = useEditorViewport(window.isOpen);
  const [draft, setDraft] = useState("");
  const [initial, setInitial] = useState("");
  const [openedFor, setOpenedFor] = useState<{
    id: string;
    marker: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const [notice, setNotice] = useState<ErrorMessage | null>(null);
  const changed = draft !== initial;
  const normalized = personName(draft);
  const validation = !draft.trim() ? "請輸入姓名" : "姓名最多 40 個字";

  function open() {
    if (
      !user ||
      typeof signInMarker !== "string" ||
      localStorageActiveTeamPreference.readSignInMarker() !== signInMarker
    ) {
      setNotice(ERROR_MESSAGES.SESSION_EXPIRED);
      return;
    }
    setOpenedFor({ id: user.id, marker: signInMarker });
    setInitial(user.name);
    setDraft(user.name);
    window.open();
  }
  function handleOpenChange(open: boolean, details: DialogRootChangeDetails) {
    if (open) return;
    if (saving) {
      details.cancel();
      return;
    }
    if (changed) {
      details.cancel();
      setAsking(true);
      return;
    }
    window.close();
  }
  async function save() {
    if (!changed) {
      window.close();
      return;
    }
    if (!normalized) return;
    if (
      !openedFor ||
      openedFor.id !== user?.id ||
      openedFor.id !== userId ||
      openedFor.marker !== signInMarker ||
      openedFor.marker !== localStorageActiveTeamPreference.readSignInMarker()
    ) {
      setNotice(ERROR_MESSAGES.SESSION_EXPIRED);
      return;
    }
    if (!navigator.onLine) {
      setNotice({
        title: "尚未儲存",
        description: "目前沒有網路，連線後才能儲存",
      });
      return;
    }
    setSaving(true);
    try {
      await apiClient(
        "/api/auth/update-user",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: normalized, userId }),
        },
        undefined,
        { suppressUnauthorizedEvent: true },
      );
      await mutate(
        (current) =>
          current && current.user.id === user?.id
            ? { ...current, user: { ...current.user, name: normalized } }
            : current,
        { revalidate: false },
      );
      window.close();
      void fetch("/api/users").catch(() => {});
    } catch (err) {
      setNotice(
        navigator.onLine
          ? resolveErrorDisplay(err)
          : { title: "尚未儲存", description: "目前沒有網路，連線後才能儲存" },
      );
    } finally {
      setSaving(false);
    }
  }
  if (!user && readError && !window.isOpen)
    return <ReadErrorPage errors={[readError]} onRetry={() => void mutate()} />;
  if (user && (user.id !== userId || isStale) && !window.isOpen)
    return <ErrorPage state="dataNotFound" />;
  return (
    <>
      {(!user || (user.id === userId && !isStale)) && (
        <Card className="w-full">
          {isConfirmed && (
            <Item>
              <ItemAvatar
                className="size-16"
                src={user?.image}
                alt={user?.name}
                fallback={<RiUserLine />}
              />
            </Item>
          )}
          <Item
            render={
              <button
                ref={rowRef}
                type="button"
                onClick={open}
                disabled={!user}
              />
            }
          >
            <ItemContent>
              <ItemTitle>姓名</ItemTitle>
              <ItemDescription className="line-clamp-none wrap-anywhere">
                {isConfirmed && user?.name}
              </ItemDescription>
            </ItemContent>
          </Item>
          {isConfirmed && (
            <Item>
              <ItemContent>
                <ItemTitle>電子郵件</ItemTitle>
                <ItemDescription className="line-clamp-none wrap-anywhere">
                  {user?.email}
                </ItemDescription>
              </ItemContent>
            </Item>
          )}
        </Card>
      )}
      <Dialog open={window.isOpen} onOpenChange={handleOpenChange}>
        <DialogContent
          ref={popup}
          size="lg"
          style={viewport && { ...viewport, transitionProperty: "none" }}
        >
          <SettingEditor
            title="姓名"
            description="修改你的帳號姓名"
            isValid={!changed || normalized !== null}
            isSaving={saving}
            submitRef={submitRef}
            onSubmit={save}
          >
            <label htmlFor={id}>姓名</label>
            <Input
              id={id}
              type="text"
              name="name"
              autoComplete="name"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              aria-invalid={changed && !normalized}
              aria-describedby={
                changed && !normalized
                  ? `${id}-description ${id}-error`
                  : `${id}-description`
              }
            />
            <p id={`${id}-description`}>隊伍管理員邀請你時，會看到這個姓名。</p>
            {changed && !normalized && (
              <p
                id={`${id}-error`}
                role="alert"
                className="text-sm text-error-text"
              >
                {validation}
              </p>
            )}
          </SettingEditor>
          <AlertDialog
            open={asking}
            canCloseWithEscape
            onOpenChange={(open) => !open && setAsking(false)}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle className="text-left">
                  要捨棄這次修改嗎？
                </AlertDialogTitle>
              </AlertDialogHeader>
              <AlertDialogBody>
                <AlertDialogDescription>
                  這次修改尚未儲存。
                </AlertDialogDescription>
              </AlertDialogBody>
              <AlertDialogFooter>
                <AlertDialogCancel>繼續編輯</AlertDialogCancel>
                <Button
                  type="button"
                  variant="outline-destructive"
                  onClick={() => {
                    setAsking(false);
                    window.close();
                  }}
                >
                  捨棄修改
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={notice !== null}
        onOpenChange={(open) => {
          if (!open) setNotice(null);
        }}
      >
        <AlertDialogContent
          finalFocus={() =>
            window.isOpen ? document.getElementById(id) : rowRef.current
          }
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{notice?.title}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogBody>
            <AlertDialogDescription>
              {notice?.description}
            </AlertDialogDescription>
          </AlertDialogBody>
          <AlertDialogFooter>
            <AlertDialogCancel>知道了</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
