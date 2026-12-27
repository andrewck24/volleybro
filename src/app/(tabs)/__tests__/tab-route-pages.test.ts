import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const tabs = "src/app/(tabs)";

const slotRoutes = readdirSync(tabs)
  .filter((entry) => entry.startsWith("@"))
  .flatMap((slot) =>
    readdirSync(join(tabs, slot), { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith("page.tsx") && !file.includes("[..."))
      .map((file) => file.slice(0, -"page.tsx".length)),
  );

it.each(slotRoutes)(
  "gives %s a page outside the kept slots, or Next drops a later navigation to it",
  (route) => {
    expect(existsSync(join(tabs, route, "page.tsx"))).toBe(true);
  },
);
