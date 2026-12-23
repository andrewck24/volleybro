import type { Lineup } from "@/entities/team";
import type { LineupList } from "@/lib/features/team/types";

export const substituteLimit = (liberoCount: number) =>
  liberoCount < 2 ? 6 - liberoCount : 6;

export const withLineupPlayerRemoved = (
  lineup: Lineup,
  list: LineupList,
  index: number,
): Lineup => {
  if (list === "starting") {
    return {
      ...lineup,
      starting: lineup.starting.map((player, i) =>
        i === index ? { ...player, id: null } : player,
      ),
    };
  }
  if (list === "substitutes") {
    return {
      ...lineup,
      substitutes: lineup.substitutes.filter((_, i) => i !== index),
    };
  }
  const liberos = lineup.liberos.filter((_, i) => i !== index);
  const mode = lineup.options.liberoReplaceMode;
  const liberoReplaceMode =
    mode <= liberos.length ? mode : liberos.length === 0 ? 0 : 1;
  return {
    ...lineup,
    liberos,
    options: { ...lineup.options, liberoReplaceMode },
  };
};
