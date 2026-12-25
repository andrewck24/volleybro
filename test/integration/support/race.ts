import type { MockInstance } from "vitest";
import { Game as GameModel } from "@/infrastructure/db/mongoose/schemas/game";

type Run = (...args: unknown[]) => { exec: () => Promise<unknown> };

export const beforeNextGuardedWrite = (
  write: () => Promise<unknown>,
  method: "findOneAndUpdate" | "updateOne" = "findOneAndUpdate",
) => {
  const original = GameModel[method].bind(GameModel) as unknown as Run;
  const spy = vi.spyOn(GameModel, method) as unknown as MockInstance<
    (...args: unknown[]) => unknown
  >;
  return spy.mockImplementationOnce((...args) => {
    const exec = async () => {
      await write();
      return original(...args).exec();
    };
    return {
      exec,
      then: (...handlers: Parameters<Promise<unknown>["then"]>) =>
        exec().then(...handlers),
    };
  });
};
