import { withRetry } from "@/shared/retry";

it("returns the last retryable failure when the retry budget is exhausted", async () => {
  const firstError = new Error("first failure");
  const lastError = new Error("last failure");
  const failures = [firstError, lastError].values();

  const outcome = await withRetry(
    [0],
    () => true,
    async () => {
      throw failures.next().value;
    },
  );

  expect(outcome).toEqual({ ok: false, retryable: true, error: lastError });
});
