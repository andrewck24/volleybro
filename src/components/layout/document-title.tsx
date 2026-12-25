"use client";

import { titleOverrideStore } from "@/hooks/use-title-override";
import { titleOfAddress } from "@/lib/page-title";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

export function DocumentTitle() {
  const pathname = usePathname();
  const override = useSyncExternalStore(
    titleOverrideStore.subscribe,
    titleOverrideStore.latest,
    titleOverrideStore.onServer,
  );
  return <title>{override ?? titleOfAddress(pathname)}</title>;
}
