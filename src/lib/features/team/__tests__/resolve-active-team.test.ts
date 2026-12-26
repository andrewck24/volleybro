import {
  decidePreferenceAction,
  resolveActiveTeam,
  type ActiveTeamResolutionInput,
  type PreferenceActionInput,
} from "@/lib/features/team/active-team-preference";

const preference = { userId: "user-1", teamId: "team-p" };
const full = { joinedTeamIds: ["team-a", "team-b"] };

describe("resolveActiveTeam", () => {
  const resolve = (overrides: Partial<ActiveTeamResolutionInput> = {}) =>
    resolveActiveTeam({
      preference: null,
      userId: undefined,
      preferredTeamStatus: "pending",
      joinedTeamIds: [],
      ...overrides,
    });

  it("offers the preferred team once its request succeeded and the user matches", () => {
    expect(
      resolve({
        preference,
        userId: "user-1",
        preferredTeamStatus: "confirmed",
        ...full,
      }),
    ).toEqual({ teamId: "team-p", verification: "verified" });
  });

  it.each([
    ["the request has not answered", "user-1", "pending"],
    ["the user has not answered", undefined, "confirmed"],
  ] as const)("offers no team while %s", (_, userId, preferredTeamStatus) => {
    expect(
      resolve({ preference, userId, preferredTeamStatus, ...full }),
    ).toEqual({ teamId: undefined, verification: "pending" });
  });

  it.each([
    ["was written for another user", "user-2", "confirmed"],
    ["was refused", "user-1", "refused"],
    ["failed without a refusal", "user-1", "failed"],
  ] as const)(
    "resolves in full when the preferred team %s",
    (_, userId, preferredTeamStatus) => {
      expect(
        resolve({ preference, userId, preferredTeamStatus, ...full }),
      ).toEqual({ teamId: "team-a", verification: "unused" });
    },
  );
});

describe("decidePreferenceAction", () => {
  const decide = (overrides: Partial<PreferenceActionInput> = {}) =>
    decidePreferenceAction({
      preference: null,
      userId: "user-1",
      preferredTeamStatus: "pending",
      teamId: "team-b",
      loadedTeamId: "team-b",
      ...overrides,
    });
  const keep = { type: "keep" };

  it("discards a refused preference only for its owner", () => {
    expect(decide({ preference, preferredTeamStatus: "refused" })).toEqual({
      type: "discard",
      preference,
    });
    expect(
      decide({ preference, userId: "user-2", preferredTeamStatus: "refused" }),
    ).toEqual(keep);
    expect(
      decide({ preference, userId: undefined, preferredTeamStatus: "refused" }),
    ).toEqual(keep);
  });

  it.each(["pending", "confirmed", "failed"] as const)(
    "keeps a preference whose request is %s, even when another team has loaded",
    (preferredTeamStatus) => {
      expect(decide({ preference, preferredTeamStatus })).toEqual(keep);
    },
  );

  it("keeps a preference while the user is unknown", () => {
    expect(
      decide({
        preference,
        userId: undefined,
        preferredTeamStatus: "confirmed",
      }),
    ).toEqual(keep);
  });

  it("without a preference stores the resolved team once it has loaded for a known user", () => {
    expect(decide()).toEqual({
      type: "store",
      preference: { userId: "user-1", teamId: "team-b" },
    });
  });

  it.each([
    ["has not loaded", { loadedTeamId: undefined }],
    ["is not the one that loaded", { loadedTeamId: "team-a" }],
    ["does not exist", { teamId: undefined, loadedTeamId: undefined }],
    ["belongs to an unknown user", { userId: undefined }],
  ] as const)(
    "without a preference stores nothing when the team %s",
    (_, o) => {
      expect(decide(o)).toEqual(keep);
    },
  );
});
