import { ERROR_PAGE_MESSAGES } from "@/lib/api/error-messages";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: ERROR_PAGE_MESSAGES.pageNotFound.title,
};

const UnknownTeamAddressPage = () => notFound();

export default UnknownTeamAddressPage;
