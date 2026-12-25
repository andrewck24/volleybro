import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "登入 | VolleyBro" };

const SignInErrorPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) => {
  const { error } = await searchParams;
  const code = [error].flat()[0] || "sign_in_failed";

  redirect(`/auth/sign-in?error=${encodeURIComponent(code)}`);
};

export default SignInErrorPage;
