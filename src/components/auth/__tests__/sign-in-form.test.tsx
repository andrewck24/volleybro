import { deferred } from "@test/support/gates";
import { server } from "@test/support/msw/server";
import {
  stubBrokenCacheStorage,
  stubCacheStorage,
} from "@test/support/storage/cache-storage";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";

let mockSearch = "";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(mockSearch),
}));

const SIGN_IN_SOCIAL = "*/api/auth/sign-in/social";

const clickGoogle = async () => {
  const user = userEvent.setup();
  const button = screen.getByRole("button", { name: /google/i });
  await user.click(button);
  return button;
};

let SignInForm: typeof import("@/components/auth/sign-in/form").default;
const loadFormAfterMswPatchesFetch = async () => {
  ({ default: SignInForm } = await import("@/components/auth/sign-in/form"));
};

beforeAll(loadFormAfterMswPatchesFetch);

beforeEach(() => {
  mockSearch = "";
});

describe("SignInForm submitting state", () => {
  it("disables Google button and marks it busy while signing in", async () => {
    const { promise, release } = deferred();
    server.use(
      http.post(SIGN_IN_SOCIAL, async () => {
        await promise;
        return HttpResponse.json({ url: "", redirect: false });
      }),
    );
    render(<SignInForm />);

    const button = await clickGoogle();

    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");

    release();
    await waitFor(() => expect(button).toBeEnabled());
  });
});

describe("SignInForm failure before redirecting", () => {
  it("tells the user sign-in failed when the request never reaches the server", async () => {
    server.use(http.post(SIGN_IN_SOCIAL, () => HttpResponse.error()));
    render(<SignInForm />);

    const button = await clickGoogle();

    expect(await screen.findByRole("alert")).toHaveTextContent("登入失敗");
    expect(button).toBeEnabled();
  });

  it("tells the user sign-in failed when the server rejects the request", async () => {
    server.use(
      http.post(SIGN_IN_SOCIAL, () =>
        HttpResponse.json({ message: "boom" }, { status: 500 }),
      ),
    );
    render(<SignInForm />);

    const button = await clickGoogle();

    expect(await screen.findByRole("alert")).toHaveTextContent("登入失敗");
    expect(button).toBeEnabled();
  });

  it("shows one alert when a retry fails after an earlier OAuth error", async () => {
    mockSearch = "error=access_denied";
    server.use(http.post(SIGN_IN_SOCIAL, () => HttpResponse.error()));
    render(<SignInForm />);

    await clickGoogle();

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("登入失敗"),
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("clears the failure when the user tries again", async () => {
    const { promise, release } = deferred();
    let attempt = 0;
    server.use(
      http.post(SIGN_IN_SOCIAL, async () => {
        attempt += 1;
        if (attempt === 1) return HttpResponse.error();
        await promise;
        return HttpResponse.json({ url: "", redirect: false });
      }),
    );
    render(<SignInForm />);

    await clickGoogle();
    await screen.findByRole("alert");
    await clickGoogle();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    release();
  });
});

describe("SignInForm cached API answers", () => {
  afterEach(() => vi.unstubAllGlobals());

  const cachesWhenSignInStarts = async () => {
    const { promise: received, release } = deferred();
    let names: string[] | undefined;
    server.use(
      http.post(SIGN_IN_SOCIAL, async () => {
        names = await caches.keys?.();
        release();
        return HttpResponse.json({ url: "", redirect: false });
      }),
    );
    render(<SignInForm />);
    await clickGoogle();
    await received;
    return names;
  };

  it("are cleared before the sign-in starts", async () => {
    stubCacheStorage("apis", "static-image-assets");

    expect(await cachesWhenSignInStarts()).toEqual(["static-image-assets"]);
  });

  it("do not block the sign-in when Cache Storage refuses", async () => {
    stubBrokenCacheStorage();

    await cachesWhenSignInStarts();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("SignInForm OAuth errors", () => {
  it("sends a failed sign-in back to this page, not Better Auth's error page", async () => {
    const { promise: received, release } = deferred();
    let errorCallbackURL: unknown;
    server.use(
      http.post(SIGN_IN_SOCIAL, async ({ request }) => {
        ({ errorCallbackURL } = (await request.json()) as {
          errorCallbackURL?: unknown;
        });
        release();
        return HttpResponse.json({ url: "", redirect: false });
      }),
    );
    render(<SignInForm />);

    await clickGoogle();
    await received;

    expect(errorCallbackURL).toBe("/auth/sign-in");
  });

  it("shows no alert without an error", () => {
    render(<SignInForm />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("tells the user they cancelled at Google", () => {
    mockSearch = "error=access_denied";
    render(<SignInForm />);
    expect(screen.getByRole("alert")).toHaveTextContent("已取消登入");
  });

  it("does not render raw OAuth error query parameters", () => {
    mockSearch =
      "error=unable_to_get_user_info&error_description=%3Cb%3Einjected%3C%2Fb%3E";
    render(<SignInForm />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("登入失敗");
    expect(alert).not.toHaveTextContent("injected");
    expect(alert).not.toHaveTextContent("unable_to_get_user_info");
    expect(document.body).not.toHaveTextContent("error_description");
  });
});

describe("test-only email sign-in", () => {
  const signInEmail = "*/api/auth/sign-in/email";

  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_TEST_EMAIL_SIGN_IN", "true"));
  afterEach(() => vi.unstubAllEnvs());

  it("keeps the email form hidden unless the server confirms eligibility", () => {
    render(<SignInForm />);
    expect(screen.queryByLabelText("電子郵件")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Google/i })).toBeVisible();
  });

  it("keeps the email form hidden in a disabled build", () => {
    vi.stubEnv("NEXT_PUBLIC_TEST_EMAIL_SIGN_IN", "false");
    render(<SignInForm hasTestEmailSignIn />);
    expect(screen.queryByLabelText("電子郵件")).not.toBeInTheDocument();
  });

  it("offers ordinary test-account input without offering registration", () => {
    render(<SignInForm hasTestEmailSignIn />);
    expect(screen.getByLabelText("電子郵件")).toHaveAttribute(
      "autocomplete",
      "username",
    );
    expect(screen.getByLabelText("密碼")).toHaveAttribute(
      "autocomplete",
      "current-password",
    );
    expect(
      screen.getByRole("button", { name: "使用測試帳號登入" }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: /Google/i })).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /註冊/ }),
    ).not.toBeInTheDocument();
  });

  it("submits the fixture to standard email sign-in with the Home callback after clearing cached answers", async () => {
    stubCacheStorage("apis", "static-image-assets");
    const { promise, release } = deferred();
    let body: unknown;
    let cacheKeys: string[] | undefined;
    server.use(
      http.post(signInEmail, async ({ request }) => {
        body = await request.json();
        cacheKeys = await caches.keys();
        release();
        return HttpResponse.json({ redirect: false, url: null });
      }),
    );
    render(<SignInForm hasTestEmailSignIn />);
    const user = userEvent.setup();
    await user.type(
      screen.getByLabelText("電子郵件"),
      "fixture@example.invalid",
    );
    await user.type(screen.getByLabelText("密碼"), "fixture-only-password");
    await user.click(screen.getByRole("button", { name: "使用測試帳號登入" }));
    await promise;
    expect(body).toMatchObject({
      email: "fixture@example.invalid",
      password: "fixture-only-password",
      callbackURL: "/home",
    });
    expect(cacheKeys).toEqual(["static-image-assets"]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("disables both sign-in choices while submitting and reports rejected credentials", async () => {
    const { promise, release } = deferred();
    server.use(
      http.post(signInEmail, async () => {
        await promise;
        return HttpResponse.json(
          { message: "Invalid email or password" },
          { status: 401 },
        );
      }),
    );
    render(<SignInForm hasTestEmailSignIn />);

    const user = userEvent.setup();
    await user.type(
      screen.getByLabelText("電子郵件"),
      "fixture@example.invalid",
    );
    await user.type(screen.getByLabelText("密碼"), "fixture-only-password");
    const button = screen.getByRole("button", { name: "使用測試帳號登入" });
    await user.click(button);
    expect(button).toBeDisabled();
    expect(screen.getByRole("button", { name: /Google/i })).toBeDisabled();

    release();
    expect(await screen.findByRole("alert")).toHaveTextContent("登入失敗");
    expect(button).toBeEnabled();
    expect(screen.getByRole("button", { name: /Google/i })).toBeEnabled();
  });
});
