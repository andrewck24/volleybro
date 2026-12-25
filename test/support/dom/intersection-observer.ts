import { act } from "@testing-library/react";

type FakeObserver = {
  callback: IntersectionObserverCallback;
  targets: Element[];
};

export const mockIntersectionObserver = () => {
  const observers: FakeObserver[] = [];
  global.IntersectionObserver = vi.fn().mockImplementation(function (
    callback: IntersectionObserverCallback,
  ) {
    const observer: FakeObserver = { callback, targets: [] };
    observers.push(observer);
    return {
      observe: (target: Element) => observer.targets.push(target),
      unobserve: vi.fn(),
      disconnect: vi.fn(),
    };
  }) as never;

  const intersect = (
    observer: FakeObserver,
    target: Element,
    isIntersecting: boolean,
  ) =>
    act(() => {
      observer.callback(
        [{ target, isIntersecting } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });

  return { observers, intersect };
};
