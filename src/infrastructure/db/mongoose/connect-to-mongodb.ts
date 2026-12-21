import mongoose from "mongoose";

declare global {
  var _mongooseConnecting: Promise<unknown> | undefined;
}

const SERVER_SELECTION_TIMEOUT_MS = 5_000;

mongoose.set("transactionAsyncLocalStorage", true);

export const connectToMongoDB = async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("Please add MONGODB_URI to env");

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  global._mongooseConnecting ??= mongoose
    .connect(uri, { serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS })
    .finally(() => {
      global._mongooseConnecting = undefined;
    });
  await global._mongooseConnecting;
  return mongoose.connection;
};
