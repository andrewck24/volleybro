"use client";
import { EntryRow } from "@/components/game/entry";
import { FOLDED_RALLIES, HOME_PLAYERS } from "@/components/landing/demo-data";
import { entriesOf } from "@/components/landing/demo-entries";
import { useRally } from "@/components/landing/rally";
import type { GamePlayerView } from "@/lib/features/game/types";
import { useEffect, useState, type CSSProperties } from "react";

const RENDERED = 11;
const PLAYERS = HOME_PLAYERS as GamePlayerView[];
const ENTRIES = entriesOf("hero");

const Row = ({
  rally,
  index,
  isAnimated,
}: {
  rally: number;
  index: number;
  isAnimated: boolean;
}) => {
  const [isMounted, setIsMounted] = useState(!isAnimated);
  useEffect(() => {
    if (isMounted) return;
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => setIsMounted(true)),
    );
    return () => cancelAnimationFrame(frame);
  }, [isMounted]);

  return (
    <div
      data-testid="landing-entry-row"
      data-is-animated={isAnimated || undefined}
      className="landing-entry-row"
      style={
        {
          "--row-index": isMounted ? index : index - 1,
          opacity: isMounted ? 1 : 0,
        } as CSSProperties
      }
    >
      <EntryRow
        entry={ENTRIES[rally - 1]!}
        score={FOLDED_RALLIES[rally - 1]!.score}
        players={PLAYERS}
        isLatest={false}
        interactive={false}
      />
    </div>
  );
};

export const HeroEntries = () => {
  const { setNo, isLive, recordedRallyCount } = useRally();
  const rallies = Array.from(
    { length: Math.min(RENDERED, Math.max(0, recordedRallyCount)) },
    (_, i) => recordedRallyCount - i,
  );
  return (
    <div inert className="contents">
      {rallies.map((rally, index) => (
        <Row
          key={`${setNo}-${rally}`}
          rally={rally}
          index={index}
          isAnimated={isLive}
        />
      ))}
    </div>
  );
};
