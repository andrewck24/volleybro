import { ErrorPage } from "@/components/custom/error/error-page";
import { InlineReadErrorVisibility } from "@/components/custom/error/read-error-context";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const gameId = "507f1f77bcf86cd799439011";
let mockPathname: string;
jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

const actions = () =>
  screen
    .queryAllByRole("button")
    .concat(screen.queryAllByRole("link"))
    .map((action) => action.textContent);

describe("ErrorPage", () => {
  beforeEach(() => {
    mockPathname = `/game/${gameId}/sets/9/entry`;
    document.title = "球員資料 | VolleyBro";
  });

  it("offers the parent page, then home, when a page does not exist", () => {
    render(<ErrorPage state="pageNotFound" />);

    expect(
      screen.getByRole("heading", { level: 1, name: "找不到這個頁面" }),
    ).toBeVisible();
    expect(actions()).toEqual(["回到比賽總覽", "回到首頁"]);
    expect(screen.getByRole("link", { name: "回到比賽總覽" })).toHaveAttribute(
      "href",
      `/game/${gameId}`,
    );
  });

  it("offers only home when the parent is missing too", () => {
    render(<ErrorPage state="dataNotFound" isParentMissing />);

    expect(actions()).toEqual(["回到首頁"]);
  });

  it("offers a retry, then one way back, when a read fails", async () => {
    const handleRetry = jest.fn();
    render(<ErrorPage state="connection" onRetry={handleRetry} />);

    expect(actions()).toEqual(["再試一次", "回到比賽總覽"]);
    await userEvent.click(screen.getByRole("button", { name: "再試一次" }));
    expect(handleRetry).toHaveBeenCalledTimes(1);
  });

  it("falls back to home beside a retry on a page without a parent", () => {
    mockPathname = "/team";
    render(<ErrorPage state="server" onRetry={() => {}} />);

    expect(actions()).toEqual(["再試一次", "回到首頁"]);
  });

  it("offers only another sign-in when sign-in failed", () => {
    mockPathname = "/auth/error";
    render(<ErrorPage state="signInFailed" />);

    expect(actions()).toEqual(["重新登入"]);
  });

  it("announces a state that appears after loading", () => {
    render(<ErrorPage state="dataNotFound" />);

    expect(screen.getByRole("alert")).toHaveTextContent("找不到這筆資料");
  });

  it("names the document while it is shown", () => {
    const { unmount } = render(<ErrorPage state="dataNotFound" />);
    expect(document.title).toBe("找不到這筆資料 | VolleyBro");

    unmount();
    expect(document.title).toBe("球員資料 | VolleyBro");
  });

  it("keeps naming the document when the route names it later, then leaves the route's name", async () => {
    const { unmount } = render(<ErrorPage state="dataNotFound" />);

    document.title = "VolleyBro";

    await waitFor(() =>
      expect(document.title).toBe("找不到這筆資料 | VolleyBro"),
    );
    unmount();
    expect(document.title).toBe("VolleyBro");
  });

  it("leaves the document title alone in a hidden tab", () => {
    render(
      <InlineReadErrorVisibility.Provider value={false}>
        <ErrorPage state="dataNotFound" />
      </InlineReadErrorVisibility.Provider>,
    );

    expect(document.title).toBe("球員資料 | VolleyBro");
  });
});
