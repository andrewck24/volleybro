"use client";

import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { clearApiCache } from "@/lib/api-cache";
import { authClient } from "@/lib/auth-client";
import { localStorageActiveTeamPreference } from "@/lib/features/team/active-team-preference-storage";
import { type FormEvent, useState } from "react";
import { RiErrorWarningLine } from "react-icons/ri";

export const TestEmailForm = ({
  isSubmitting,
  isDisabled,
  onSubmitting,
}: {
  isSubmitting: boolean;
  isDisabled: boolean;
  onSubmitting: (isSubmitting: boolean) => void;
}) => {
  const [hasFailed, setHasFailed] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isDisabled) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    onSubmitting(true);
    setHasFailed(false);
    try {
      await localStorageActiveTeamPreference.clearAccountHint();
      await clearApiCache();
      const { error } = await authClient.signIn.email({
        email,
        password,
        callbackURL: "/home",
      });
      if (error) setHasFailed(true);
    } catch {
      setHasFailed(true);
    } finally {
      onSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <p className="text-sm font-medium">測試帳號</p>
      {hasFailed && (
        <Alert variant="error">
          <RiErrorWarningLine />
          <AlertTitle className="mb-0">登入失敗，請確認帳號與密碼。</AlertTitle>
        </Alert>
      )}
      <Label htmlFor="test-email">電子郵件</Label>
      <Input
        id="test-email"
        name="email"
        type="email"
        autoComplete="username"
        required
        disabled={isDisabled}
      />
      <Label htmlFor="test-password">密碼</Label>
      <Input
        id="test-password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        disabled={isDisabled}
      />
      <Button
        type="submit"
        size="lg"
        loading={isSubmitting}
        disabled={isDisabled}
      >
        使用測試帳號登入
      </Button>
    </form>
  );
};
