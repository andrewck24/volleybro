import { ErrorPage } from "@/components/custom/error/error-page";
import {
  CoveredByWindow,
  InlineReadErrorVisibility,
} from "@/components/custom/error/read-error-context";
import { DocumentTitle } from "@/components/layout/document-title";
import { render, waitFor } from "@testing-library/react";

let mockPathname: string;
jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

interface ScreenProps {
  hasError?: boolean;
  isTabShown?: boolean;
  isCovered?: boolean;
  hasWindowError?: boolean;
}

const Screen = ({
  hasError = false,
  isTabShown = true,
  isCovered = false,
  hasWindowError = false,
}: ScreenProps) => (
  <>
    <DocumentTitle />
    <InlineReadErrorVisibility.Provider value={isTabShown}>
      <CoveredByWindow.Provider value={isCovered}>
        {hasError && <ErrorPage state="pageNotFound" />}
      </CoveredByWindow.Provider>
    </InlineReadErrorVisibility.Provider>
    {hasWindowError && <ErrorPage state="dataNotFound" />}
  </>
);

describe("DocumentTitle", () => {
  beforeEach(() => {
    mockPathname = "/user";
    document.title = "VolleyBro";
  });

  it("names the document after the address, and follows it", () => {
    const { rerender } = render(<Screen />);
    expect(document.title).toBe("設定 | VolleyBro");

    mockPathname = "/team/new";
    rerender(<Screen />);
    expect(document.title).toBe("建立球隊 | VolleyBro");
  });

  it("takes the title back when the router writes another one", async () => {
    render(<Screen />);

    document.title = "球隊 | VolleyBro";

    await waitFor(() => expect(document.title).toBe("設定 | VolleyBro"));
  });

  it("names an error page while it is shown, then the address again", () => {
    mockPathname = "/team";
    const { rerender } = render(<Screen hasError />);
    expect(document.title).toBe("找不到這個頁面 | VolleyBro");

    rerender(<Screen />);
    expect(document.title).toBe("球隊 | VolleyBro");
  });

  it("ignores the error page of a hidden tab", () => {
    render(<Screen hasError isTabShown={false} />);

    expect(document.title).toBe("設定 | VolleyBro");
  });

  it("ignores the error page of a tab behind a window", () => {
    mockPathname = "/team/new";
    render(<Screen hasError isCovered />);

    expect(document.title).toBe("建立球隊 | VolleyBro");
  });

  it("names the error page inside a window", () => {
    mockPathname = "/team/new";
    render(<Screen hasError isCovered hasWindowError />);

    expect(document.title).toBe("找不到這筆資料 | VolleyBro");
  });
});
