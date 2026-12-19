"use client";

import { RoleSelect } from "@/components/team/role-select";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { FormSubmitError } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/components/ui/use-toast";
import { PlayerRole, PlayerStatus } from "@/entities/player";
import { ErrorNotice } from "@/components/custom/error/error-notice";
import { apiClient, ApiClientError } from "@/lib/api/api-client";
import type { ErrorMessage } from "@/lib/api/error-messages";
import { resolveErrorDisplay, showErrorToast } from "@/lib/api/error-toast";
import { OWNER_LABEL, ROLE_LABELS } from "@/lib/constants/labels";
import type { PlayerView } from "@/lib/features/team/types";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useSWRConfig } from "swr";

interface MembershipSectionProps {
  player: PlayerView;
  teamId: string;
  ownerPlayerId?: string;
  isCurrentOwner: boolean;
  isSelf: boolean;
}

export function MembershipSection({
  player,
  teamId,
  ownerPlayerId,
  isCurrentOwner,
  isSelf,
}: MembershipSectionProps) {
  const { toast } = useToast();
  const { mutate } = useSWRConfig();
  const router = useRouter();
  const status = player.status;
  const isJoined = status === PlayerStatus.JOINED;
  const isOwnerPlayer = player.id === ownerPlayerId;
  const canManage = !isOwnerPlayer && !isSelf;

  const [removeOpen, setRemoveOpen] = useState(false);
  const [removeError, setRemoveError] = useState<ErrorMessage | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferError, setTransferError] = useState<ErrorMessage | null>(null);
  const [isTransferring, setIsTransferring] = useState(false);

  const revalidate = () => {
    mutate(`/api/players/${player.id}`);
    mutate(`/api/teams/${teamId}/players`);
  };

  const handleRemove = async () => {
    setRemoveError(null);
    setIsRemoving(true);
    try {
      await apiClient(`/api/players/${player.id}`, {
        method: "DELETE",
      });

      setRemoveOpen(false);
      toast({
        title: "球員已刪除",
        description: `${player.name} 已從名單中刪除`,
      });
      mutate(`/api/teams/${teamId}/players`);
      router.replace(`/team/${teamId}`);
    } catch (err) {
      setRemoveError(resolveErrorDisplay(err));
    } finally {
      setIsRemoving(false);
    }
  };

  const handleTransferOwnership = async () => {
    setTransferError(null);
    setIsTransferring(true);
    try {
      await apiClient(`/api/teams/${teamId}/ownership`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newOwnerId: player.id }),
      });

      setTransferOpen(false);
      toast({
        title: "所有權已移轉",
        description: `${player.name} 已成為新擁有者`,
      });
      revalidate();
      mutate(`/api/teams/${teamId}`);
    } catch (err) {
      setTransferError(resolveErrorDisplay(err));
    } finally {
      setIsTransferring(false);
    }
  };

  return (
    <>
      {status === PlayerStatus.NONE && (
        <InviteSection
          player={player}
          teamId={teamId}
          onSuccess={revalidate}
          toast={toast}
        />
      )}

      {status === PlayerStatus.INVITED && (
        <InvitedSection player={player} onSuccess={revalidate} toast={toast} />
      )}

      {isJoined && (
        <JoinedSection
          player={player}
          isOwnerPlayer={isOwnerPlayer}
          onSuccess={revalidate}
          toast={toast}
        />
      )}

      {canManage && (
        <>
          <Separator />
          <AlertDialog
            open={removeOpen}
            onOpenChange={(open) => {
              setRemoveOpen(open);
              if (!open) setRemoveError(null);
            }}
          >
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost-destructive"
                className="w-full"
                disabled={isRemoving}
              >
                刪除球員
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  確定要將 {player.name} 從名單中刪除嗎？
                </AlertDialogTitle>
              </AlertDialogHeader>
              <AlertDialogBody>
                <AlertDialogDescription>
                  刪除後這名球員將從名單上移除，無法繼續使用隊伍相關功能。
                </AlertDialogDescription>
              </AlertDialogBody>
              {removeError && <ErrorNotice message={removeError} />}
              <AlertDialogFooter>
                <AlertDialogCancel>取消</AlertDialogCancel>
                <Button
                  variant="outline-destructive"
                  onClick={handleRemove}
                  loading={isRemoving}
                >
                  確認刪除
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}

      {isJoined && !isOwnerPlayer && isCurrentOwner && (
        <>
          <Separator />
          <div className="space-y-2">
            {player.role === PlayerRole.ADMIN ? (
              <AlertDialog
                open={transferOpen}
                onOpenChange={(open) => {
                  setTransferOpen(open);
                  if (!open) setTransferError(null);
                }}
              >
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost-destructive"
                    className="w-full"
                    disabled={isTransferring}
                  >
                    移轉所有權給此球員
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      確定要將隊伍所有權移轉給 {player.name} 嗎？
                    </AlertDialogTitle>
                  </AlertDialogHeader>
                  <AlertDialogBody>
                    <AlertDialogDescription>
                      移轉後 {player.name} 將成為新擁有者，你仍保有管理員身分。
                    </AlertDialogDescription>
                  </AlertDialogBody>
                  {transferError && <ErrorNotice message={transferError} />}
                  <AlertDialogFooter>
                    <AlertDialogCancel>取消</AlertDialogCancel>
                    <Button
                      variant="outline-destructive"
                      onClick={handleTransferOwnership}
                      loading={isTransferring}
                    >
                      確認移轉
                    </Button>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : (
              <>
                <Button
                  variant="ghost"
                  className="w-full"
                  disabled
                  aria-describedby="transfer-requires-admin"
                >
                  移轉所有權給此球員
                </Button>
                <p
                  id="transfer-requires-admin"
                  className="text-sm text-muted-foreground"
                >
                  請先將其設為管理員，才能移轉擁有權
                </p>
              </>
            )}
          </div>
        </>
      )}
    </>
  );
}

type FoundUser = { id: string; name: string; image?: string };

type AccountSearch =
  | { status: "idle" | "searching" | "not-found" }
  | { status: "found"; user: FoundUser }
  | { status: "failed"; error: ErrorMessage };

function InviteSection({
  player,
  teamId,
  onSuccess,
  toast,
}: {
  player: PlayerView;
  teamId: string;
  onSuccess: () => void;
  toast: ReturnType<typeof useToast>["toast"];
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<PlayerRole>(PlayerRole.MEMBER);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [search, setSearch] = useState<AccountSearch>({ status: "idle" });
  const searchVersion = useRef(0);
  const canInvite = search.status === "found" || search.status === "not-found";

  const handleSearch = async () => {
    if (!email) return;
    const version = ++searchVersion.current;
    setSearch({ status: "searching" });

    try {
      const user = await apiClient<FoundUser>(
        `/api/users?email=${encodeURIComponent(email)}&teamId=${encodeURIComponent(teamId)}`,
      );
      if (version === searchVersion.current)
        setSearch({ status: "found", user });
    } catch (error) {
      if (version !== searchVersion.current) return;
      if (error instanceof ApiClientError && error.status === 404) {
        setSearch({ status: "not-found" });
      } else {
        setSearch({ status: "failed", error: resolveErrorDisplay(error) });
      }
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canInvite || isSubmitting) return;
    setIsSubmitting(true);

    try {
      await apiClient(`/api/players/${player.id}/memberships`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role }),
      });

      toast({ title: "邀請已發送", description: `已向 ${email} 發送邀請` });
      setEmail("");
      setRole(PlayerRole.MEMBER);
      setSearch({ status: "idle" });
      onSuccess();
    } catch (err) {
      showErrorToast(err, toast);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium">發送邀請</h3>
      <form onSubmit={handleInvite} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="invite-email">電子郵件</Label>
          <div className="flex gap-2">
            <Input
              id="invite-email"
              type="email"
              placeholder="user@example.com"
              value={email}
              onChange={(e) => {
                searchVersion.current += 1;
                setEmail(e.target.value);
                setSearch({ status: "idle" });
              }}
              disabled={isSubmitting}
              required
            />
            <Button
              type="button"
              variant="outline"
              onClick={handleSearch}
              disabled={!email || isSubmitting}
              loading={search.status === "searching"}
              loadingText="搜尋中..."
            >
              搜尋
            </Button>
          </div>
        </div>

        {canInvite && (
          <div className="rounded-md bg-muted/50 p-3 text-sm">
            {search.status === "found" ? (
              <p className="text-foreground">
                找到用戶：
                <span className="font-medium">{search.user.name}</span>
              </p>
            ) : (
              <p className="text-muted-foreground">
                此 email 尚未在系統中註冊，邀請將以 email 方式發送。
              </p>
            )}
          </div>
        )}

        {search.status === "failed" && <FormSubmitError error={search.error} />}

        <div className="space-y-1.5">
          <Label>角色</Label>
          <RoleSelect value={role} onChange={setRole} disabled={isSubmitting} />
        </div>
        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={!canInvite}
          loading={isSubmitting}
          loadingText="發送中..."
        >
          發送邀請
        </Button>
      </form>
    </div>
  );
}

function InvitedSection({
  player,
  onSuccess,
  toast,
}: {
  player: PlayerView;
  onSuccess: () => void;
  toast: ReturnType<typeof useToast>["toast"];
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleCancel = async () => {
    setIsSubmitting(true);

    try {
      await apiClient(`/api/players/${player.id}/memberships`, {
        method: "DELETE",
      });

      toast({ title: "邀請已取消" });
      onSuccess();
    } catch (err) {
      showErrorToast(err, toast);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium">邀請狀態</h3>
      <div className="rounded-md bg-muted/50 p-3 text-sm">
        {player.userId ? (
          <p className="text-muted-foreground">
            已邀請已註冊用戶（
            <span className="font-medium text-foreground">
              userId: {player.userId}
            </span>
            ）
          </p>
        ) : (
          <p className="text-muted-foreground">
            已邀請{" "}
            <span className="font-medium text-foreground">{player.email}</span>
          </p>
        )}
      </div>
      <Button
        variant="outline"
        className="w-full"
        onClick={handleCancel}
        loading={isSubmitting}
        loadingText="取消中..."
      >
        取消邀請
      </Button>
    </div>
  );
}

function JoinedSection({
  player,
  isOwnerPlayer,
  onSuccess,
  toast,
}: {
  player: PlayerView;
  isOwnerPlayer: boolean;
  onSuccess: () => void;
  toast: ReturnType<typeof useToast>["toast"];
}) {
  const [role, setRole] = useState<PlayerRole>(
    player.role || PlayerRole.MEMBER,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleUpdateRole = async () => {
    setIsSubmitting(true);

    try {
      await apiClient(`/api/players/${player.id}/memberships`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });

      toast({
        title: "角色已變更",
        description: `已變更為${ROLE_LABELS[role]}`,
      });
      onSuccess();
    } catch (err) {
      showErrorToast(err, toast);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isOwnerPlayer) {
    return (
      <div className="space-y-3">
        <h3 className="text-sm font-medium">隊籍</h3>
        <div className="rounded-md bg-muted/50 p-3 text-sm">
          <p className="font-medium">{OWNER_LABEL}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium">隊籍管理</h3>
      <div className="space-y-1.5">
        <Label>角色</Label>
        <RoleSelect value={role} onChange={setRole} disabled={isSubmitting} />
      </div>
      <Button
        className="w-full"
        onClick={handleUpdateRole}
        disabled={role === player.role}
        loading={isSubmitting}
        loadingText="變更中..."
      >
        變更角色
      </Button>
    </div>
  );
}
