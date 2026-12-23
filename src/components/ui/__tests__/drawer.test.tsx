import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerOverlay,
  DrawerTitle,
} from "@/components/ui/drawer";
import { fireEvent, render, screen } from "@testing-library/react";
import { pointerEvent } from "@test/support/dom/pointer-event";

describe("DrawerOverlay", () => {
  it("covers the web content viewport without safe-area overreach", () => {
    render(
      <Drawer open>
        <DrawerOverlay data-testid="drawer-overlay" />
      </Drawer>,
    );

    expect(screen.getByTestId("drawer-overlay")).toHaveClass("inset-0");
  });
});

describe("DrawerContent", () => {
  const VAUL_OPENING_MS = 500;

  const openDrawer = () => {
    render(
      <Drawer open>
        <DrawerContent>
          <DrawerTitle>Sheet</DrawerTitle>
          <DrawerDescription>Content</DrawerDescription>
        </DrawerContent>
      </Drawer>,
    );
    jest.advanceTimersByTime(VAUL_OPENING_MS);
  };

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("follows one finger that drags down", () => {
    openDrawer();
    const drawer = screen.getByRole("dialog");

    fireEvent(drawer, pointerEvent("pointerdown", 100, { clientY: 100 }));
    fireEvent(drawer, pointerEvent("pointermove", 100, { clientY: 200 }));

    expect(drawer).toHaveStyle({ transform: "translate3d(0, 100px, 0)" });
  });

  it("stays in place while two fingers pinch to zoom", () => {
    openDrawer();
    const drawer = screen.getByRole("dialog");

    fireEvent(drawer, pointerEvent("pointerdown", 100, { clientY: 100 }));
    fireEvent(
      drawer,
      pointerEvent("pointerdown", 200, { clientY: 50, isPrimary: false }),
    );
    fireEvent(drawer, pointerEvent("pointermove", 100, { clientY: 200 }));

    expect(drawer).not.toHaveAttribute(
      "style",
      expect.stringContaining("transform"),
    );
  });
});
