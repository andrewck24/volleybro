import { viewport } from "@/app/layout";

jest.mock("@/app/serwist-provider", () => ({ SerwistProvider: null }));

const WCAG_ZOOM = 2;

it("lets people zoom every page to at least 200%", () => {
  expect(viewport.userScalable ?? true).toBe(true);
  expect(viewport.maximumScale ?? Infinity).toBeGreaterThanOrEqual(WCAG_ZOOM);
});
