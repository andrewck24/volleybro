import { readFileSync } from "node:fs";
import { MongoClient } from "mongodb";

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export const NEW_CAPTURE_LOGIN =
  "Saved session unavailable. Log in again and save a new storage state.";

function readSessionToken(storageState: string): string {
  try {
    const { cookies } = JSON.parse(readFileSync(storageState, "utf8")) as {
      cookies?: { name?: string; value?: string }[];
    };
    const cookie = cookies?.find(
      (entry) => entry?.name === "better-auth.session_token",
    );
    const token = decodeURIComponent(cookie?.value ?? "").split(".", 1)[0];
    if (token) return token;
  } catch {
    throw new Error(NEW_CAPTURE_LOGIN);
  }
  throw new Error(NEW_CAPTURE_LOGIN);
}

export async function extendCaptureSession(
  uri: string,
  storageState: string,
): Promise<void> {
  const now = new Date();
  const token = readSessionToken(storageState);
  let status: "matched" | "missing" | "wrong-database";
  try {
    const client = new MongoClient(uri);
    try {
      const db = client.db();
      if (db.databaseName !== "test") {
        status = "wrong-database";
      } else {
        const { matchedCount } = await db.collection("sessions").updateOne(
          { token, expiresAt: { $gt: now } },
          {
            $set: {
              expiresAt: new Date(now.getTime() + YEAR_MS),
              updatedAt: now,
            },
          },
          { upsert: false },
        );
        status = matchedCount === 1 ? "matched" : "missing";
      }
    } finally {
      await client.close();
    }
  } catch {
    throw new Error("Could not extend the saved session in the test database.");
  }
  if (status === "wrong-database") {
    throw new Error(
      "Session extension requires MONGODB_URI to select the test database.",
    );
  }
  if (status === "missing") throw new Error(NEW_CAPTURE_LOGIN);
}
