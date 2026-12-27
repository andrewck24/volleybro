import { TeamNicknameSchema } from "@/shared/team-nickname";

it.each([
  ["海風排球", true],
  ["海風排球隊", false],
  ["Volley24", true],
  ["Volley240", false],
  ["海風VB24", true],
  ["海風VB240", false],
  ["カナＡ１", true],
  ["カナＡ１２", false],
  ["𠮷𠮷𠮷𠮷A", false],
  ["ｶﾅé12345", true],
  ["", true],
])("validates the display width of %j", (nickname, expected) => {
  expect(TeamNicknameSchema.safeParse(nickname).success).toBe(expected);
});
