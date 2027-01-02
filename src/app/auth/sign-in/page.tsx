import type { Metadata } from "next";
import { SIGN_IN_TITLE } from "@/lib/page-title";
import SignInForm from "@/components/auth/sign-in/form";
import { connection } from "next/server";
import { canUseTestEmailSignIn } from "@/infrastructure/auth/auth";

export const metadata: Metadata = { title: SIGN_IN_TITLE };

const SignInPage = async () => {
  if (process.env.NEXT_PUBLIC_TEST_EMAIL_SIGN_IN !== "true")
    return <SignInForm />;

  await connection();
  return <SignInForm hasTestEmailSignIn={await canUseTestEmailSignIn()} />;
};

export default SignInPage;
