import type { Metadata } from "next";
import { SIGN_IN_TITLE } from "@/lib/page-title";
import SignInForm from "@/components/auth/sign-in/form";

export const metadata: Metadata = { title: SIGN_IN_TITLE };

const SignInPage = () => {
  return <SignInForm />;
};

export default SignInPage;
