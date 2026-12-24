import { clsx, ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const twMerge = extendTailwindMerge({
  extend: {
    theme: { spacing: ["control", "control-lg", "gutter"] },
    classGroups: { "font-size": [{ text: ["body-list", "subheadline"] }] },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
