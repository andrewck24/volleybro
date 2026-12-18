type LineupSlot = { id: string | null };
export type GameForCheck = {
  sets?: { lineups?: { home?: { starting?: LineupSlot[] } } }[];
};

export function assertSixPlayerLineup(
  game: GameForCheck,
  setIndex: number,
): void {
  const starting = game.sets?.[setIndex]?.lineups?.home?.starting;
  if (!starting) throw new Error(`Game has no set ${setIndex} lineup`);
  const players = starting.filter((slot) => slot.id != null).length;
  if (players !== 6) {
    throw new Error(
      `Set ${setIndex} has ${players} starting players, expected 6`,
    );
  }
}
