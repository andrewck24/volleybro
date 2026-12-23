export const pointerEvent = (
  type: string,
  clientX: number,
  { clientY = 0, isPrimary = true } = {},
) =>
  Object.assign(
    new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY }),
    { isPrimary },
  );
