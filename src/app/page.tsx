import { Landing } from "@/components/landing";
import { StatusBarColor } from "@/components/layout/status-bar-color";
import type { Metadata, Viewport } from "next";
import { LANDING_TITLE } from "@/lib/page-title";

export const metadata: Metadata = { title: LANDING_TITLE };

export const viewport: Viewport = {
  maximumScale: 5,
  userScalable: true,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#10687e" },
    { media: "(prefers-color-scheme: dark)", color: "#0a2f38" },
  ],
};

const LandingPage = () => (
  <>
    <StatusBarColor color="var(--free-zone)" />
    <Landing />
  </>
);

export default LandingPage;
