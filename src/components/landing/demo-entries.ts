import { SET_RALLIES } from "@/components/landing/demo-data";
import { EntryType } from "@/entities/game";
import type { EntryView } from "@/lib/features/game/types";

export const entriesOf = (
  idPrefix: string,
  count = SET_RALLIES.length,
): EntryView[] =>
  SET_RALLIES.slice(0, count).map((rally, seq) => ({
    type: EntryType.RALLY,
    id: `${idPrefix}-${seq}`,
    seq,
    ...rally,
  }));
