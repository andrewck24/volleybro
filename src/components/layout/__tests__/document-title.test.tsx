import { ErrorPage } from "@/components/custom/error/error-page";
import {
  CoveredByWindow,
  InlineReadErrorVisibility,
} from "@/components/custom/error/read-error-context";
import { DocumentTitle } from "@/components/layout/document-title";
import { render, within } from "@testing-library/react";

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
  });

  it("names the document after the address, and follows it", () => {
    const { rerender } = render(<Screen />);
    expect(document.title).toBe("設定 | VolleyBro");
    expect(within(document.head).getAllByText(/VolleyBro/)).toHaveLength(1);

    mockPathname = "/team/new";
    rerender(<Screen />);
    expect(document.title).toBe("建立球隊 | VolleyBro");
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

  it("names the error page inside a window", () => {
    mockPathname = "/team/new";
    render(<Screen hasError isCovered hasWindowError />);

    expect(document.title).toBe("找不到這筆資料 | VolleyBro");
  });
});
