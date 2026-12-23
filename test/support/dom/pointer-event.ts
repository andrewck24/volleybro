export const pointerEvent = (
  type: string,
  clientX: number,
  { isPrimary = true } = {},
) =>
  Object.assign(
    new MouseEvent(type, { bubbles: true, cancelable: true, clientX }),
    { isPrimary },
  );
