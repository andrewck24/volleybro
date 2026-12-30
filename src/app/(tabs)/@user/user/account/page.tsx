import { Header } from "@/components/layout/header";
import { Account } from "@/components/user/account";

export default function Page() {
  return (
    <>
      <Header title="帳號" backHref="/user" />
      <Account />
    </>
  );
}
