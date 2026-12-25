import SignInErrorPage from "@/app/auth/error/page";
import { redirect } from "next/navigation";

jest.mock("next/navigation", () => ({ redirect: jest.fn() }));

describe("/auth/error", () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ["its code", { error: "state_mismatch" }, "state_mismatch"],
    ["a cancelled sign-in", { error: "access_denied" }, "access_denied"],
    ["a code that needs encoding", { error: "a b&c=d" }, "a%20b%26c%3Dd"],
    ["the first of repeated codes", { error: ["first", "second"] }, "first"],
    ["a fallback for no code", {}, "sign_in_failed"],
    ["a fallback for an empty code", { error: "" }, "sign_in_failed"],
  ])("sends the user to sign-in with %s", async (_case, query, code) => {
    await SignInErrorPage({ searchParams: Promise.resolve(query) });

    expect(redirect).toHaveBeenLastCalledWith(`/auth/sign-in?error=${code}`);
  });
});
