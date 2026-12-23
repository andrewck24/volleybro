import "@testing-library/jest-dom";
import { act } from "@testing-library/react/pure";
import { toHaveNoViolations } from "jest-axe";
import type { ImageProps } from "next/image";
import type { LinkProps as NextLinkProps } from "next/link";
import React from "react";
import {
  clearImmediate as nodeClearImmediate,
  setImmediate as nodeSetImmediate,
} from "node:timers";
import { setImmediate as nextTurn } from "node:timers/promises";

import { releaseGates } from "../support/gates";
import { server } from "../support/msw/server";
import "./shared";

expect.extend(toHaveNoViolations);

globalThis.setImmediate ??= nodeSetImmediate as typeof setImmediate;
globalThis.clearImmediate ??= nodeClearImmediate;

const pendingReads = new Set<Promise<Response>>();
let interceptedFetch: typeof fetch;

async function settleReads() {
  while (pendingReads.size > 0) {
    await act(async () => {
      await Promise.allSettled(pendingReads);
      await nextTurn();
    });
  }
}

beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" });
  interceptedFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const method =
      init?.method ?? (input instanceof Request ? input.method : "GET");
    const request = interceptedFetch(input, init);
    if (method.toUpperCase() !== "GET") return request;

    pendingReads.add(request);
    return request.finally(() => {
      pendingReads.delete(request);
    });
  };
});

afterEach(async () => {
  releaseGates();
  await settleReads();
  server.resetHandlers();
});
afterAll(async () => {
  await settleReads();
  globalThis.fetch = interceptedFetch;
  server.close();
});

global.IntersectionObserver = jest
  .fn()
  .mockImplementation((_callback, options) => ({
    disconnect: jest.fn(),
    observe: jest.fn(),
    unobserve: jest.fn(),
    root: options?.root || null,
    rootMargin: options?.rootMargin || "0px",
    thresholds: options?.threshold ? [options.threshold] : [0],
    takeRecords: jest.fn().mockReturnValue([]),
  }));

global.ResizeObserver = jest.fn().mockImplementation((_callback) => ({
  disconnect: jest.fn(),
  observe: jest.fn(),
  unobserve: jest.fn(),
}));

if (!HTMLElement.prototype.setPointerCapture) {
  HTMLElement.prototype.setPointerCapture = jest.fn();
  HTMLElement.prototype.releasePointerCapture = jest.fn();
  HTMLElement.prototype.hasPointerCapture = jest.fn(() => false);
}

const jsdomGetComputedStyle = window.getComputedStyle.bind(window);
window.getComputedStyle = (element, pseudoElement) => {
  const style = jsdomGetComputedStyle(element, pseudoElement);
  if (!style.transform) style.transform = "none";
  return style;
};

Object.defineProperty(window, "matchMedia", {
  writable: true,
  configurable: true,
  value: jest.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: jest.fn(),
    removeListener: jest.fn(),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    dispatchEvent: jest.fn(),
  })),
});

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    children,
    href,
    ...props
  }: NextLinkProps & { children: React.ReactNode }) =>
    React.createElement("a", { href: href.toString(), ...props }, children),
}));

jest.mock("next/image", () => ({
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
