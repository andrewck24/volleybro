import { ErrorPage } from "@/components/custom/error/error-page";
import { Header } from "@/components/layout/header";
import { ERROR_PAGE_MESSAGES } from "@/lib/api/error-messages";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: ERROR_PAGE_MESSAGES.pageNotFound.title,
};

const TeamNotFound = () => (
  <>
    <Header title="球隊" />
    <ErrorPage state="pageNotFound" />
  </>
);

export default TeamNotFound;
