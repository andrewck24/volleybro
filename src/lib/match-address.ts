export const overviewAddress = (gameId: string) => `/game/${gameId}`;

export const recordingAddress = (gameId: string, setIndex: number) =>
  `${overviewAddress(gameId)}/sets/${setIndex}/entry`;
