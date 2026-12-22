import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { render, screen } from "@testing-library/react";

jest.mock("react-icons/ri", () => ({
  RiLoader4Line: ({ className }: { className?: string }) => (
    <span data-testid="spinner-icon" className={className}>
      spinner
    </span>
  ),
}));

describe("Button loading props", () => {
  it("merges custom design-token text classes through twMerge", () => {
    expect(cn("text-body-list", "text-xl")).toBe("text-xl");
    expect(cn("text-xl", "text-subheadline")).toBe("text-subheadline");
  });

  describe("loading prop", () => {
    it("renders children normally when loading is false", () => {
      render(<Button>Submit</Button>);
      expect(screen.getByRole("button")).toHaveTextContent("Submit");
      expect(screen.queryByTestId("spinner-icon")).not.toBeInTheDocument();
    });

    it("shows spinner and disables button when loading is true", () => {
      render(<Button loading>Submit</Button>);
      const btn = screen.getByRole("button");
      expect(btn).toBeDisabled();
      expect(btn).toHaveAttribute("aria-busy", "true");
      expect(screen.getByTestId("spinner-icon")).toBeInTheDocument();
    });

    it("covers a label without an icon so the width holds and the name stays", () => {
      render(<Button loading>Submit</Button>);
      expect(screen.getByRole("button")).toHaveAccessibleName(/Submit/);
      expect(screen.getByRole("button")).toHaveClass("relative");
      expect(screen.getByText("Submit")).toHaveClass("opacity-0");
      expect(screen.getByTestId("spinner-icon")).toHaveClass("absolute");
    });

    it("swaps the icon for the spinner so the width holds", () => {
      render(
        <Button loading>
          <svg data-testid="icon" />
          Submit
        </Button>,
      );
      expect(screen.queryByTestId("icon")).not.toBeInTheDocument();
      expect(screen.getAllByTestId("spinner-icon")).toHaveLength(1);
      expect(screen.getByRole("button")).toHaveTextContent("Submit");
    });

    it("swaps a trailing icon inside a fragment in place", () => {
      render(
        <Button loading>
          <>
            Next
            <svg data-testid="icon" />
          </>
        </Button>,
      );
      expect(screen.queryByTestId("icon")).not.toBeInTheDocument();
      expect(screen.getByRole("button")).toHaveTextContent(/^Next\s*spinner$/);
    });

    it("leads with the spinner and drops the icon when loadingText is given", () => {
      render(
        <Button loading loadingText="Saving">
          <>
            Submit
            <svg data-testid="icon" />
          </>
        </Button>,
      );
      expect(screen.queryByTestId("icon")).not.toBeInTheDocument();
      expect(screen.getByRole("button")).toHaveTextContent(
        /^spinner\s*Saving$/,
      );
    });

    it("merges with explicit disabled prop", () => {
      render(<Button disabled>Submit</Button>);
      expect(screen.getByRole("button")).toBeDisabled();
    });
  });

  describe("loadingText prop", () => {
    it("replaces children with loadingText when loading and loadingText provided", () => {
      render(
        <Button loading loadingText="Saving...">
          Submit
        </Button>,
      );
      const btn = screen.getByRole("button");
      expect(btn).toHaveTextContent("Saving...");
      expect(btn).not.toHaveTextContent("Submit");
    });

    it("ignores loadingText when loading is false", () => {
      render(<Button loadingText="Saving...">Submit</Button>);
      expect(screen.getByRole("button")).toHaveTextContent("Submit");
      expect(screen.queryByText("Saving...")).not.toBeInTheDocument();
    });
  });

  describe("asChild prop", () => {
    it("ignores loading when asChild is true", () => {
      render(
        <Button asChild loading>
          <a href="/test">Link</a>
        </Button>,
      );
      const link = screen.getByRole("link");
      expect(link).not.toHaveAttribute("aria-busy");
      expect(screen.queryByTestId("spinner-icon")).not.toBeInTheDocument();
    });
  });
});
