import { viewport as appViewport } from "@/app/layout";
import { viewport as landingViewport } from "@/app/page";

jest.mock("@/app/serwist-provider", () => ({ SerwistProvider: null }));
jest.mock("@/components/landing", () => ({ Landing: null }));

const WCAG_ZOOM = 2;

it("keeps the app pages at their own scale, as a native app does", () => {
  expect(appViewport).toMatchObject({ maximumScale: 1, userScalable: false });
});

it("lets people zoom the landing page to at least 200%", () => {
  const viewport = { ...appViewport, ...landingViewport };
  expect(viewport.userScalable).toBe(true);
  expect(viewport.maximumScale).toBeGreaterThanOrEqual(WCAG_ZOOM);
});
