import type { PlayingFormat } from "@/entities/game";

export const MAX_ATTEMPTS = 5;

export type VersionedGame<Id> = {
  _id: Id;
  result?: { winner?: string; endedBy?: string } | null;
  info: { format: PlayingFormat };
  sets?: { ver?: number }[];
};

export const atVer = (path: string, ver: number) => ({
  [`${path}.ver`]: ver ? ver : { $not: { $gt: 0 } },
});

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
  "info.format.maxSets": info.format.maxSets ?? { $type: "null" as const },
  "info.format.targetScore": info.format.targetScore ?? null,
  "info.format.decidingSetTargetScore": info.format.decidingSetTargetScore,
  ...Object.assign(
    {},
    ...sets.map(({ ver }, i) => atVer(`sets.${i}`, ver ?? 0)),
  ),
});
