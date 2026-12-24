"use client";

import { notFound, usePathname } from "next/navigation";

const decoded = (path: string) =>
  path.split("/").map(decodeURIComponent).join("/");

export function UnknownTeamAddress({ address }: { address: string }) {
  if (decoded(usePathname()) === decoded(address)) notFound();
  return null;
}
