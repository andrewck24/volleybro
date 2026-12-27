import { getTeamNames } from "./team-names.helper";

it("prefers each match short name, then its full name, then the side label", () => {
  expect(
    getTeamNames({
      teams: {
        home: { name: "海風排球隊", nickname: "海風" },
        away: { name: "山城排球隊", nickname: "" },
      },
    }),
  ).toEqual({ home: "海風", away: "山城排球隊" });
  expect(
    getTeamNames({
      teams: {
        home: { name: "" },
        away: { name: "" },
      },
    }),
  ).toEqual({ home: "我方", away: "對手" });
});
