"use client";

import { useEffect, useState } from "react";

import { DecisionCard } from "@/components/decision-card";
import { Accordion } from "@/components/ui/accordion";
import { decisionAnchor, type DecisionRecord } from "@/lib/decision-record";

function useOpenRecords(decisions: DecisionRecord[]) {
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [target, setTarget] = useState<{ anchor: string }>();

  useEffect(() => {
    if (!target) return;
    const card = document.getElementById(target.anchor);
    const animations = card?.getAnimations?.({ subtree: true }) ?? [];
    Promise.allSettled(animations.map(({ finished }) => finished)).then(() =>
      card?.scrollIntoView(),
    );
  }, [target]);

  useEffect(() => {
    function openFromHash() {
      const anchor = window.location.hash.slice(1);
      if (!/^app-[0-9]{4}$/.test(anchor)) return;
      const record = decisions.find(({ id }) => decisionAnchor(id) === anchor);
      if (!record) return;
      setOpenIds((ids) =>
        ids.includes(record.id) ? ids : [...ids, record.id],
      );
      setTarget({ anchor });
    }

    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    window.addEventListener("popstate", openFromHash);
    return () => {
      window.removeEventListener("hashchange", openFromHash);
      window.removeEventListener("popstate", openFromHash);
    };
  }, [decisions]);

  return [openIds, setOpenIds] as const;
}

export function DecisionTimeline({
  decisions = [],
}: {
  decisions?: DecisionRecord[];
}) {
  const [openIds, setOpenIds] = useOpenRecords(decisions);

  if (decisions.length === 0) return null;

  return (
    <div className="not-prose relative my-6 pl-8 before:absolute before:inset-y-3 before:left-3 before:w-px before:bg-border">
      <Accordion type="multiple" value={openIds} onValueChange={setOpenIds}>
        {decisions.map((record) => (
          <DecisionCard
            key={record.id}
            record={record}
            isOpen={openIds.includes(record.id)}
          />
        ))}
      </Accordion>
    </div>
  );
}
