import type { Metadata } from "next";
import SignInForm from "@/components/auth/sign-in/form";

export const metadata: Metadata = { title: "登入 | VolleyBro" };

const SignInPage = () => {
  return <SignInForm />;
};

export default SignInPage;
