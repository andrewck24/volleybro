import mongoose from "mongoose";
import { deferred, releaseGates } from "@test/support/gates";

vi.unmock("@/infrastructure/db/mongoose/connect-to-mongodb");

import { connectToMongoDB } from "@/infrastructure/db/mongoose/connect-to-mongodb";

describe("connectToMongoDB", () => {
  beforeEach(() => {
    process.env.MONGODB_URI = "mongodb://127.0.0.1:1/test";
  });

  afterEach(() => {
    releaseGates();
    vi.restoreAllMocks();
  });

  it("connects once for concurrent calls while the first is in flight", async () => {
    const connect = vi
      .spyOn(mongoose, "connect")
      .mockImplementation(async () => mongoose);

    await Promise.all([connectToMongoDB(), connectToMongoDB()]);

    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("shares one in-flight connect with a reloaded copy of the module", async () => {
    const connect = vi
      .spyOn(mongoose, "connect")
      .mockImplementation(async () => mongoose);
    const loadCopy = async () => {
      vi.resetModules();
      const loaded =
        await import("@/infrastructure/db/mongoose/connect-to-mongodb");
      return loaded.connectToMongoDB;
    };
    const first = await loadCopy();
    const second = await loadCopy();
    expect(first).not.toBe(second);

    await Promise.all([first(), second()]);

    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("holds every concurrent caller until the shared connect settles", async () => {
    const gate = deferred();
    vi.spyOn(mongoose, "connect").mockImplementation(async () => {
      await gate.promise;
      return mongoose;
    });
    const settled: string[] = [];

    const calls = [connectToMongoDB(), connectToMongoDB()].map((call, i) =>
      call.then(() => settled.push(`caller ${i}`)),
    );
    await Promise.resolve();
    expect(settled).toEqual([]);

    gate.release();
    await Promise.all(calls);

    expect(settled).toHaveLength(2);
  });

  it("retries on the next call after a failed connect", async () => {
    const connect = vi
      .spyOn(mongoose, "connect")
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce(mongoose);

    await expect(connectToMongoDB()).rejects.toThrow("down");
    await connectToMongoDB();

    expect(connect).toHaveBeenCalledTimes(2);
  });
});
