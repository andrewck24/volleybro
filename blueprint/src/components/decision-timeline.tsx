"use client";

import { useEffect, useState } from "react";

import { DecisionCard } from "@/components/decision-card";
import { Accordion } from "@/components/ui/accordion";
import { decisionAnchor, type DecisionRecord } from "@/lib/decision-record";

const PANEL_BEFORE_TRANSITION = "[data-starting-style]:not([hidden])";

function useOpenRecords(decisions: DecisionRecord[]) {
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [target, setTarget] = useState<{ anchor: string }>();

  useEffect(() => {
    if (!target) return;
    const card = document.getElementById(target.anchor);
    let frame = requestAnimationFrame(function scrollAfterTransition() {
      if (card?.querySelector(PANEL_BEFORE_TRANSITION)) {
        frame = requestAnimationFrame(scrollAfterTransition);
        return;
      }
      const animations = card?.getAnimations?.({ subtree: true }) ?? [];
      Promise.allSettled(animations.map(({ finished }) => finished)).then(() =>
        card?.scrollIntoView(),
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);

  useEffect(() => {
    function handleAddressChange() {
      const anchor = window.location.hash.slice(1);
      if (!/^app-[0-9]{4}$/.test(anchor)) return;
      const record = decisions.find(({ id }) => decisionAnchor(id) === anchor);
      if (!record) return;
      setOpenIds((ids) =>
        ids.includes(record.id) ? ids : [...ids, record.id],
      );
      setTarget({ anchor });
    }

    handleAddressChange();
    window.addEventListener("hashchange", handleAddressChange);
    window.addEventListener("popstate", handleAddressChange);
    return () => {
      window.removeEventListener("hashchange", handleAddressChange);
      window.removeEventListener("popstate", handleAddressChange);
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
      <Accordion multiple value={openIds} onValueChange={setOpenIds}>
        {decisions.map((record) => (
          <DecisionCard key={record.id} record={record} />
        ))}
      </Accordion>
    </div>
  );
}
