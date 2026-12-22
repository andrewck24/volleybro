import type { Preview } from "@storybook/nextjs-vite";
import "../src/app/globals.css";

import { Toaster } from "../src/components/ui/toaster";

import { withThemeByClassName } from "@storybook/addon-themes";
import { Noto_Sans_TC, Saira } from "next/font/google";

const saira = Saira({
  subsets: ["latin"],
  variable: "--font-saira",
  display: "swap",
});

const notoSansTC = Noto_Sans_TC({
  subsets: ["latin"],
  variable: "--font-noto-sans-tc",
  display: "fallback",
});

if (typeof document !== "undefined") {
  document.documentElement.classList.add(saira.variable, notoSansTC.variable);
}

const preview: Preview = {
  parameters: {
    viewport: {
      options: {
        mobile320: {
          name: "320px",
          styles: { width: "320px", height: "568px" },
          type: "mobile",
        },
        mobile390: {
          name: "390px",
          styles: { width: "390px", height: "844px" },
          type: "mobile",
        },
        desktop1280: {
          name: "1280px",
          styles: { width: "1280px", height: "800px" },
          type: "desktop",
        },
      },
    },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
  },
  decorators: [
    (Story) => (
      <>
        <Story />
        <Toaster />
      </>
    ),
    withThemeByClassName({
      themes: {
        light: "light",
        dark: "dark",
      },
      defaultTheme: "light",
    }),
  ],
};

export default preview;
