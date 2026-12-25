"use client";

import { useDocumentTitle } from "@/hooks/use-document-title";
import { titleOfAddress } from "@/lib/page-title";
import { usePathname } from "next/navigation";

export function DocumentTitle() {
  useDocumentTitle(titleOfAddress(usePathname()));
  return null;
}
