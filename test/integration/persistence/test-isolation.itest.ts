import mongoose from "mongoose";

import { useFakeAuth } from "../support/auth";
import { seedGame } from "../support/seed";

it("has every declared index built before the first test starts", async () => {
  const missing = await Promise.all(
    Object.values(mongoose.models).map(
      async (model) => (await model.diffIndexes()).toCreate,
    ),
  );

  expect(mongoose.modelNames()).not.toHaveLength(0);
  expect(missing.flat()).toEqual([]);
});

describe("each test starts from empty collections", () => {
  beforeEach(() => useFakeAuth());

  it("writes a game", async () => {
    await seedGame();
    expect(await mongoose.connection.collection("games").countDocuments()).toBe(
      1,
    );
  });

  it("finds nothing the previous test wrote", async () => {
    expect(await mongoose.connection.collection("games").countDocuments()).toBe(
      0,
    );
  });
});
