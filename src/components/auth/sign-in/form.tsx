"use client";
import { AuthSheet } from "@/components/auth/sheet";
import { TestEmailForm } from "@/components/auth/sign-in/test-email-form";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { clearApiCache } from "@/lib/api-cache";
import { authClient } from "@/lib/auth-client";
import { localStorageActiveTeamPreference } from "@/lib/features/team/active-team-preference-storage";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { FcGoogle } from "react-icons/fc";
import { RiErrorWarningLine } from "react-icons/ri";

const GOOGLE_BRAND_BUTTON =
  "h-auto min-h-control-lg w-full bg-[#131314] px-4 py-2 text-base whitespace-normal text-[#e3e3e3] inset-ring-[#8e918f] hover:bg-[#2b2b2d] dark:bg-white dark:text-[#1f1f1f] dark:inset-ring-[#747775] dark:hover:bg-[#f2f2f2] focus-visible:ring-2 focus-visible:ring-primary-text dark:focus-visible:ring-primary-text [&>svg]:size-5";

const SIGN_IN_FAILED_MESSAGE = "登入失敗，請再按一次下方按鈕。";

const signInErrorMessage = (code: string) =>
  code === "access_denied"
    ? "已取消登入，要登入請再按一次下方按鈕。"
    : SIGN_IN_FAILED_MESSAGE;

const SignInError = ({ hasFailed }: { hasFailed: boolean }) => {
  const searchParams = useSearchParams();
  const code = searchParams.get("error");
  const message = hasFailed
    ? SIGN_IN_FAILED_MESSAGE
    : code && signInErrorMessage(code);
  if (!message) return null;

  return (
    <Alert variant="error">
      <RiErrorWarningLine />
      <AlertTitle className="mb-0">{message}</AlertTitle>
    </Alert>
  );
};

const SignInForm = ({
  hasTestEmailSignIn = false,
}: {
  hasTestEmailSignIn?: boolean;
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const [isEmailSubmitting, setIsEmailSubmitting] = useState(false);

  const handleGoogleSignIn = async () => {
    if (isEmailSubmitting) return;
    setIsSubmitting(true);
    setHasFailed(false);
    try {
      await localStorageActiveTeamPreference.clearAccountHint();
      await clearApiCache();
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/home",
        errorCallbackURL: "/auth/sign-in",
      });
      if (error) setHasFailed(true);
    } catch {
      setHasFailed(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthSheet title="登入或註冊">
      <Suspense>
        <SignInError hasFailed={hasFailed} />
      </Suspense>
      <Button
        variant="outline"
        size="lg"
        className={GOOGLE_BRAND_BUTTON}
        onClick={handleGoogleSignIn}
        loading={isSubmitting}
        disabled={isEmailSubmitting}
      >
        <FcGoogle />
        使用 Google 帳戶登入
      </Button>
      {process.env.NEXT_PUBLIC_TEST_EMAIL_SIGN_IN === "true" &&
        hasTestEmailSignIn && (
          <TestEmailForm
            isSubmitting={isEmailSubmitting}
            isDisabled={isSubmitting || isEmailSubmitting}
            onSubmitting={setIsEmailSubmitting}
          />
        )}
      <p className="text-sm text-pretty text-muted-foreground">
        登入即表示您同意服務條款與隱私權政策。
      </p>
    </AuthSheet>
  );
};

export default SignInForm;
