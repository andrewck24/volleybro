"use client";

import { notFound, usePathname } from "next/navigation";

export function UnknownTeamAddress() {
  if (usePathname().startsWith("/team/")) notFound();
  return null;
}
