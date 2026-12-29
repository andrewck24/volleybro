export class Stop extends Error {
  readonly name = "Stop";
}

export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return "Unknown error";
  if (error instanceof Stop) return error.message;
  const mayNameTheServer =
    error.name.startsWith("Mongo") && error.name !== "MongoServerError";
  const { code } = error as { code?: unknown };
  const label = [error.name, code].filter(Boolean).join(" ");
  return mayNameTheServer
    ? `${label}; its message is not shown, because it can name the server`
    : `${label}: ${error.message.replace(/mongodb(\+srv)?:\/\/\S+/g, "<connection string>")}`;
}
