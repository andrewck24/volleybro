import { SWRProvider } from "@/components/layout/swr-provider";
import { Toaster } from "@/components/ui/toaster";
import { API_UNAUTHORIZED_EVENT, apiClient } from "@/lib/api/api-client";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useState } from "react";
import useSWR from "swr";
import useSWRInfinite from "swr/infinite";

import { deferred } from "@test/support/gates";
import { server } from "@test/support/msw/server";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { anyToast, dismissToast } from "@test/support/react/toasts";

const mockPush = vi.fn();
const mockRouter = { push: mockPush };
vi.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
}));

const Probe = () => {
  const { mutate } = useSWR("/api/probe", (url: string) => apiClient(url), {
    shouldRetryOnError: false,
  });
  const [settled, setSettled] = useState(0);
  const handleClick = async () => {
    await mutate().catch(() => {});
    setSettled((count) => count + 1);
  };
  return (
    <>
      <button onClick={() => void handleClick()}>refresh</button>
      <output>{settled}</output>
    </>
  );
};

const refresh = async () => {
  const marker = screen.getByRole("status");
  const next = Number(marker.textContent) + 1;
  await userEvent.click(screen.getByRole("button", { name: "refresh" }));
  await waitFor(() => expect(marker).toHaveTextContent(String(next)));
};

const renderProvider = (children: React.ReactNode = <span>child</span>) =>
  render(
    <SWRProvider>
      {children}
      <Toaster />
    </SWRProvider>,
  );

const respondWith = (status: number, body: object) =>
  server.use(http.get("/api/probe", () => HttpResponse.json(body, { status })));

const fireUnauthorized = () =>
  act(() => {
    window.dispatchEvent(new CustomEvent(API_UNAUTHORIZED_EVENT));
  });

type Named = { name: string };

const NameReader = () => {
  const { data } = useSWR(
    "/api/probe",
    (url: string) => apiClient<Named>(url),
    { focusThrottleInterval: 0 },
  );
  return <p>{data?.name}</p>;
};

const ListReader = () => {
  const { data } = useSWRInfinite(
    () => "/api/probe-list",
    (url: string) => apiClient<Named>(url),
  );
  return <p>{data?.[0]?.name}</p>;
};

const answerNames = (path = "/api/probe") => {
  const answers = { name: "Old", reads: 0 };
  server.use(
    http.get(path, () => {
      answers.reads += 1;
      return HttpResponse.json({ name: answers.name });
    }),
  );
  return answers;
};

const renderReader = (reader: React.ReactNode) =>
  render(
    <SwrIsolation>
      <SWRProvider>{reader}</SWRProvider>
    </SwrIsolation>,
  );

const firePageTransition = (type: "pagehide" | "pageshow", persisted = true) =>
  act(() => {
    window.dispatchEvent(new PageTransitionEvent(type, { persisted }));
  });

describe("SWRProvider", () => {
  beforeEach(() => {
    mockPush.mockClear();
  });

  it("renders children", () => {
    renderProvider();
    expect(screen.getByText("child")).toBeInTheDocument();
  });

  it("shows an error toast when a request fails", async () => {
    respondWith(500, { code: "UNEXPECTED", reason: "UNHANDLED_ERROR" });

    renderProvider(<Probe />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "哎呀，發球掛網！",
    );
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("reports a read again only after it has succeeded in between", async () => {
    const failure = { code: "UNEXPECTED", reason: "UNHANDLED_ERROR" };
    respondWith(500, failure);
    renderProvider(<Probe />);
    await waitFor(() => expect(anyToast()).toHaveLength(1));
    await dismissToast();

    await refresh();
    expect(anyToast()).toHaveLength(0);

    respondWith(200, {});
    await refresh();
    respondWith(500, failure);
    await refresh();

    await waitFor(() => expect(anyToast()).toHaveLength(1));
  });

  it("redirects only once when a 401 triggers both error paths", async () => {
    respondWith(401, { code: "AUTHENTICATION", reason: "SESSION_REQUIRED" });

    renderProvider(<Probe />);

    expect(await screen.findByRole("alert")).toHaveTextContent("登入逾期");
    fireUnauthorized();
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith("/auth/sign-in");
  });

  describe("api:unauthorized event listener", () => {
    it("redirects to sign-in when the event is dispatched", () => {
      renderProvider();

      fireUnauthorized();

      expect(mockPush).toHaveBeenCalledWith("/auth/sign-in");
    });

    it("redirects only once when two events fire in quick succession", () => {
      renderProvider();

      fireUnauthorized();
      fireUnauthorized();

      expect(mockPush).toHaveBeenCalledTimes(1);
    });

    it("stops listening on unmount", () => {
      const { unmount } = renderProvider();

      unmount();
      fireUnauthorized();

      expect(mockPush).not.toHaveBeenCalled();
    });
  });

  it("reads again when the browser restores a frozen page", async () => {
    const team = answerNames();
    const list = answerNames("/api/probe-list");
    renderReader(
      <>
        <NameReader />
        <ListReader />
      </>,
    );
    await waitFor(() => expect(screen.getAllByText("Old")).toHaveLength(2));
    team.name = "New team";
    list.name = "New list";

    firePageTransition("pageshow");

    expect(await screen.findByText("New team")).toBeInTheDocument();
    expect(await screen.findByText("New list")).toBeInTheDocument();
  });

  it("does not read again when a page is shown for the first time", async () => {
    const team = answerNames();
    renderReader(<NameReader />);
    await screen.findByText("Old");

    firePageTransition("pageshow", false);
    server.use(http.get("/api/later", () => HttpResponse.json({})));
    await apiClient("/api/later");

    expect(team.reads).toBe(1);
  });

  it("reads once when the focus read of a restored page already started", async () => {
    const team = answerNames();
    renderReader(<NameReader />);
    await screen.findByText("Old");
    team.name = "New team";

    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    firePageTransition("pageshow");

    await screen.findByText("New team");
    expect(team.reads).toBe(2);
  });

  it("reads again what was still being read when the page was left", async () => {
    const stale = deferred();
    let reads = 0;
    server.use(
      http.get("/api/probe", async () => {
        reads += 1;
        if (reads > 1) return HttpResponse.json({ name: "New team" });
        await stale.promise;
        return HttpResponse.json({ name: "Old" });
      }),
    );
    renderReader(<NameReader />);
    await waitFor(() => expect(reads).toBe(1));

    firePageTransition("pagehide");
    firePageTransition("pageshow");

    expect(await screen.findByText("New team")).toBeInTheDocument();
    stale.release();
  });
});
