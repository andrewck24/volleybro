"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

export function usePageWindow() {
  const pathname = usePathname();
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  if (openedOn !== null && openedOn !== pathname) setOpenedOn(null);

  const open = useCallback(() => setOpenedOn(pathname), [pathname]);
  const close = useCallback(() => setOpenedOn(null), []);

  useEffect(() => {
    const closeRestoredPage = (event: PageTransitionEvent) => {
      if (event.persisted) close();
    };
    window.addEventListener("pageshow", closeRestoredPage);
    return () => window.removeEventListener("pageshow", closeRestoredPage);
  }, [close]);

  return { isOpen: openedOn === pathname, open, close };
}
