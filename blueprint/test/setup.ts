import "@testing-library/jest-dom/vitest";
import { releaseGates } from "../../test/support/gates";
import { server } from "../../test/support/msw/server";

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  releaseGates();
  server.resetHandlers();
});
afterAll(() => server.close());
