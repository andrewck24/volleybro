import "@testing-library/jest-dom/vitest";
import { toHaveNoViolations } from "jest-axe";
import type { ImageProps } from "next/image";
import type { LinkProps as NextLinkProps } from "next/link";
import React from "react";
import {
  clearImmediate as nodeClearImmediate,
  setImmediate as nodeSetImmediate,
} from "node:timers";

import { releaseGates } from "../support/gates";
import {
  settleReads,
  startTrackingReads,
  stopTrackingReads,
} from "@test/support/msw/pending-reads";
import { server } from "../support/msw/server";
import "./shared";

expect.extend(toHaveNoViolations);

Object.assign(globalThis, {
  jest: {
    advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms),
  },
});

globalThis.setImmediate ??= nodeSetImmediate as typeof setImmediate;
globalThis.clearImmediate ??= nodeClearImmediate;

beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" });
  startTrackingReads();
});

afterEach(async () => {
  releaseGates();
  await settleReads();
  server.resetHandlers();
});
afterAll(async () => {
  await settleReads();
  stopTrackingReads();
  server.close();
});

global.IntersectionObserver = vi
  .fn()
  .mockImplementation(function (_callback, options) {
    return {
      disconnect: vi.fn(),
      observe: vi.fn(),
      unobserve: vi.fn(),
      root: options?.root || null,
      rootMargin: options?.rootMargin || "0px",
      thresholds: options?.threshold ? [options.threshold] : [0],
      takeRecords: vi.fn().mockReturnValue([]),
    };
  });

global.ResizeObserver = vi.fn().mockImplementation(function () {
  return {
    disconnect: vi.fn(),
    observe: vi.fn(),
    unobserve: vi.fn(),
  };
});

class JsdomPointerEvent extends MouseEvent implements Partial<PointerEvent> {
  readonly pointerType: string;

  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerType = init.pointerType ?? "";
  }
}

globalThis.PointerEvent ??= JsdomPointerEvent as typeof PointerEvent;

if (!HTMLElement.prototype.setPointerCapture) {
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
}

Object.defineProperty(window, "matchMedia", {
  writable: true,
  configurable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

vi.mock("next/link", () => ({
  __esModule: true,
  default: ({
    children,
    href,
    ...props
  }: NextLinkProps & { children: React.ReactNode }) =>
    React.createElement("a", { href: href.toString(), ...props }, children),
}));

vi.mock("next/image", () => ({
  __esModule: true,
  default: ({ src, alt, width, height, ...rest }: ImageProps) => {
    const {
      fill: _fill,
      priority: _priority,
      quality: _quality,
      sizes: _sizes,
      ...imgProps
    } = rest;

    return React.createElement("img", {
      src: typeof src === "string" ? src : "",
      alt: alt ?? "",
      width,
      height,
      ...imgProps,
    });
  },
}));
