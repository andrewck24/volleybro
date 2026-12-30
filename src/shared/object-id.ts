export const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

export const newObjectId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
