import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { EditDialogContainer } from "@/components/layout/edit-dialog-container";
import { useLeavePageWarning } from "@/hooks/use-leave-page-warning";

const mockClose = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
});

const clearDraft = vi.fn();

describe("EditDialogContainer", () => {
  it("renders title and children", () => {
    render(
      <EditDialogContainer
        title="編輯球隊"
        fullPageHref="/team/123/edit"
        isDirty={false}
        clearDraft={clearDraft}
        onClose={mockClose}
      >
        <div>form content</div>
      </EditDialogContainer>,
    );
    expect(screen.getByText("編輯球隊")).toBeInTheDocument();
    expect(screen.getByText("form content")).toBeInTheDocument();
  });

  it("closes immediately when not dirty", () => {
    render(
      <EditDialogContainer
        title="編輯球隊"
        fullPageHref="/team/123/edit"
        isDirty={false}
        clearDraft={clearDraft}
        onClose={mockClose}
      >
        <div>form</div>
      </EditDialogContainer>,
    );
    fireEvent.click(screen.getByRole("button", { name: "關閉" }));
    expect(mockClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("放棄變更？")).not.toBeInTheDocument();
  });

  it("shows AlertDialog when dirty and close is clicked", () => {
    render(
      <EditDialogContainer
        title="編輯球隊"
        fullPageHref="/team/123/edit"
        isDirty={true}
        clearDraft={clearDraft}
        onClose={mockClose}
      >
        <div>form</div>
      </EditDialogContainer>,
    );
    fireEvent.click(screen.getByRole("button", { name: "關閉" }));
    expect(screen.getByText("放棄變更？")).toBeInTheDocument();
    expect(mockClose).not.toHaveBeenCalled();
  });

  it("clears draft and closes on discard confirm", () => {
    render(
      <EditDialogContainer
        title="編輯球隊"
        fullPageHref="/team/123/edit"
        isDirty={true}
        clearDraft={clearDraft}
        onClose={mockClose}
      >
        <div>form</div>
      </EditDialogContainer>,
    );
    fireEvent.click(screen.getByRole("button", { name: "關閉" }));
    fireEvent.click(screen.getByRole("button", { name: "放棄變更" }));
    expect(clearDraft).toHaveBeenCalledTimes(1);
    expect(mockClose).toHaveBeenCalledTimes(1);
  });

  it("maximize does not close the window", () => {
    render(
      <EditDialogContainer
        title="編輯球隊"
        fullPageHref="#full-page"
        isDirty={false}
        clearDraft={clearDraft}
        onClose={mockClose}
      >
        <div>form</div>
      </EditDialogContainer>,
    );
    fireEvent.click(screen.getByRole("button", { name: "全頁模式" }));
    expect(mockClose).not.toHaveBeenCalled();
  });

  it("maximize lets the full-page navigation through the leave warning", () => {
    const DirtyForm = () => {
      useLeavePageWarning(true);
      return <div>form</div>;
    };
    render(
      <EditDialogContainer
        title="編輯球隊"
        fullPageHref="#full-page"
        isDirty={true}
        clearDraft={clearDraft}
        onClose={mockClose}
      >
        <DirtyForm />
      </EditDialogContainer>,
    );
    const unload = () => new Event("beforeunload", { cancelable: true });

    const beforeExpand = unload();
    window.dispatchEvent(beforeExpand);
    expect(beforeExpand.defaultPrevented).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "全頁模式" }));

    const duringExpand = unload();
    window.dispatchEvent(duringExpand);
    expect(duringExpand.defaultPrevented).toBe(false);
  });

  it("adds a history entry for the full page, keeping the opener's", async () => {
    render(
      <EditDialogContainer
        title="編輯球隊"
        fullPageHref="#new-entry"
        isDirty={false}
        clearDraft={clearDraft}
        onClose={mockClose}
      >
        <div>form</div>
      </EditDialogContainer>,
    );
    const entries = window.history.length;

    fireEvent.click(screen.getByRole("button", { name: "全頁模式" }));

    await waitFor(() => expect(window.history.length).toBe(entries + 1));
  });

  it("links dialog to an srOnly description", () => {
    render(
      <EditDialogContainer
        title="編輯球隊"
        fullPageHref="/team/123/edit"
        isDirty={false}
        clearDraft={clearDraft}
        onClose={mockClose}
      >
        <div>form</div>
      </EditDialogContainer>,
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAccessibleDescription("編輯球隊表單");
  });
});
