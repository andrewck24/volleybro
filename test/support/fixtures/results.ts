export const byScore = (win: boolean | null) =>
  win === null
    ? null
    : {
        winner: win ? ("home" as const) : ("away" as const),
        endedBy: "score" as const,
      };
