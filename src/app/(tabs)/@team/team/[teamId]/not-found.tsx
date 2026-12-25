import { ErrorPage } from "@/components/custom/error/error-page";
import { Header } from "@/components/layout/header";

const TeamNotFound = () => (
  <>
    <Header title="球隊" />
    <ErrorPage state="pageNotFound" />
  </>
);

export default TeamNotFound;
