import { Header } from "@/components/layout/header";
import { Account } from "@/components/user/account";

export default async function Page({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  return (
    <>
      <Header title="帳號" backHref="/user" />
      <Account userId={userId} />
    </>
  );
}
