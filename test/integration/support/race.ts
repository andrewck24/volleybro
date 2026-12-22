import { Game as GameModel } from "@/infrastructure/db/mongoose/schemas/game";

export const beforeNextGuardedWrite = (write: () => Promise<unknown>) => {
  const findOneAndUpdate = GameModel.findOneAndUpdate.bind(GameModel);
  return jest.spyOn(GameModel, "findOneAndUpdate").mockImplementationOnce(
    (...args) =>
      ({
        exec: async () => {
          await write();
          return findOneAndUpdate(...args).exec();
        },
      }) as unknown as ReturnType<typeof GameModel.findOneAndUpdate>,
  );
};
