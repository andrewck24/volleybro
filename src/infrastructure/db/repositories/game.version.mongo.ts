export const MAX_ATTEMPTS = 5;

type StoredScoring = {
  setCount?: number | null;
  targetScore?: number | null;
  decidingSetPoints?: number | null;
};

export type VersionedGame<Id> = {
  _id: Id;
  result?: { winner?: string; endedBy?: string } | null;
  info?: { scoring?: StoredScoring };
  sets?: { ver?: number }[];
};

export const atVer = (path: string, ver: number) => ({
  [`${path}.ver`]: ver ? ver : { $not: { $gt: 0 } },
});

const storedSetCount = (setCount: number | null | undefined) => {
  if (setCount === undefined) return { $exists: false };
  return setCount === null ? { $type: "null" as const } : setCount;
};

export const unchangedSince = <Id>({
  _id,
  result,
  info,
  sets = [],
}: VersionedGame<Id>) => ({
  _id,
  sets: { $size: sets.length },
  "result.winner": result?.winner ?? null,
  "result.endedBy": result?.endedBy ?? null,
  "info.scoring.setCount": storedSetCount(info?.scoring?.setCount),
  "info.scoring.targetScore": info?.scoring?.targetScore ?? null,
  "info.scoring.decidingSetPoints": info?.scoring?.decidingSetPoints ?? null,
  ...Object.assign(
    {},
    ...sets.map(({ ver }, i) => atVer(`sets.${i}`, ver ?? 0)),
  ),
});
