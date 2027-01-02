import { createTeamController } from "@/interface/controllers/team/team.controller";
import { User } from "@/infrastructure/db/mongoose/schemas/user";
import { PlayerModel } from "@/infrastructure/db/mongoose/schemas/player";

it("uses the current account name for the new team owner", async () => {
  const user = await User.create({
    name: "原本",
    email: "team-owner@example.com",
  });
  await User.updateOne({ _id: user._id }, { name: "新名字" });
  const team = await createTeamController({
    name: "測試隊伍",
    userId: user.id,
  });
  const player = await PlayerModel.findById(team.ownerPlayerId);
  expect(player?.name).toBe("新名字");
});
