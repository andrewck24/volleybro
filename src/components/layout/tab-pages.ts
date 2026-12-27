import type { Tab } from "@/components/layout/tab-container";

export const tabRoutes: Partial<Record<Tab, string>> = {};

export const scrollPositions = new Map<string, number>();

export function forgetTabPages() {
  for (const tab of Object.keys(tabRoutes) as Tab[]) delete tabRoutes[tab];
  scrollPositions.clear();
}
