import "./integration.preload.js";

import { randomUUID } from "node:crypto";

import mongoose from "mongoose";
import { inject } from "vitest";

vi.mock("@/infrastructure/auth/services", { spy: true });
vi.mock("@/infrastructure/auth/auth", () => ({
  auth: { api: { getSession: vi.fn() } },
}));
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

process.env.INTEGRATION_MONGODB_URI = inject("mongoUri");
process.env.MONGODB_URI ??= "mongodb://127.0.0.1:27017/integration-placeholder";

mongoose.set("transactionAsyncLocalStorage", true);

beforeAll(async () => {
  const name = `itest-${randomUUID()}`;
  await mongoose.connect(process.env.INTEGRATION_MONGODB_URI!, {
    dbName: name,
    appName: name,
  });
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.init()),
  );
}, 60_000);

afterEach(async () => {
  const { collections } = mongoose.connection;
  await Promise.all(Object.values(collections).map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
