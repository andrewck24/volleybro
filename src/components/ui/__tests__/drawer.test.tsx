import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerOverlay,
  DrawerTitle,
} from "@/components/ui/drawer";
import { act, fireEvent, render, screen } from "@testing-library/react";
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
  const DRAGGED_PX = 30;
  const EVENT_GAP_MS = 100;

  const openDrawer = () => {
    const onOpenChange = jest.fn();
    render(
      <Drawer open onOpenChange={onOpenChange}>
        <DrawerContent>
          <DrawerTitle>Sheet</DrawerTitle>
          <DrawerDescription>Content</DrawerDescription>
        </DrawerContent>
      </Drawer>,
    );
    act(() => jest.advanceTimersByTime(VAUL_OPENING_MS));
    return onOpenChange;
  };

  const point = (type: string, clientY: number, isPrimary = true) => {
    fireEvent(
      screen.getByRole("dialog"),
      pointerEvent(type, 100, { clientY, isPrimary }),
    );
    act(() => jest.advanceTimersByTime(EVENT_GAP_MS));
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockReturnValue({ height: 400, width: 390 } as DOMRect);
    jest.spyOn(window, "getComputedStyle").mockReturnValue({
      transform: `matrix(1, 0, 0, 1, 0, ${DRAGGED_PX})`,
    } as CSSStyleDeclaration);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it("closes when one finger drags it down", () => {
    const onOpenChange = openDrawer();

    point("pointerdown", 100);
    point("pointermove", 300);
    point("pointerout", 300);

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("stays open when the other finger of a pinch is outside it", () => {
    const onOpenChange = openDrawer();

    point("pointerdown", 100);
    fireEvent(
      document.body,
      pointerEvent("pointerdown", 100, { isPrimary: false }),
    );
    point("pointermove", 300);
    point("pointerout", 300);

    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("stays open when the second finger lands after a short drag", () => {
    const onOpenChange = openDrawer();

    point("pointerdown", 100);
    point("pointermove", 100 + DRAGGED_PX);
    point("pointerdown", 10, false);
    point("pointermove", 300);
    point("pointerout", 300);

    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("stays open when the second finger of a pinch lifts first", () => {
    const onOpenChange = openDrawer();

    point("pointerdown", 100);
    point("pointermove", 100 + DRAGGED_PX);
    point("pointerdown", 500, false);
    point("pointerup", 500, false);
    point("pointerout", 500, false);

    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("keeps its snap point when a pinch starts away from the last pointer position", () => {
    const setActiveSnapPoint = jest.fn();
    render(
      <Drawer
        open
        modal={false}
        snapPoints={["80px", 1]}
        activeSnapPoint="80px"
        setActiveSnapPoint={setActiveSnapPoint}
      >
        <DrawerContent>
          <DrawerTitle>Sheet</DrawerTitle>
          <DrawerDescription>Content</DrawerDescription>
        </DrawerContent>
      </Drawer>,
    );
    act(() => jest.advanceTimersByTime(VAUL_OPENING_MS));
    point("pointermove", 400);
    setActiveSnapPoint.mockClear();

    point("pointerdown", 700);
    point("pointerdown", 300, false);
    point("pointerout", 700);

    expect(setActiveSnapPoint).not.toHaveBeenCalledWith(1);
  });

  it("closes on the first tap outside after a pinch", () => {
    const onOpenChange = openDrawer();
    point("pointerdown", 100);
    point("pointerdown", 50, false);
    point("pointerout", 100);

    fireEvent(document.body, pointerEvent("pointerdown", 5));
    fireEvent.click(document.body);
    act(() => jest.advanceTimersByTime(EVENT_GAP_MS));

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
