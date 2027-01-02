import { Header } from "@/components/layout/header";
import { About } from "@/components/user/about";
import packageInfo from "../../../../../../package.json";

export default function Page() {
  return (
    <>
      <Header title="關於此 App" backHref="/user" />
      <About version={packageInfo.version} />
    </>
  );
}
