"use client";

import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import {
  decisionAnchor,
  decisionLabel,
  pullRequestNumber,
  type DecisionRecord,
} from "@/lib/decision-record";
import { renderInline } from "@/lib/render-inline";

function supersessionLabel(supersededBy: string) {
  const pr = pullRequestNumber(supersededBy);
  if (pr) return `PR #${pr}`;
  return decisionLabel(supersededBy);
}

export function DecisionCard({ record }: { record: DecisionRecord }) {
  return (
    <AccordionItem
      value={record.id}
      id={decisionAnchor(record.id)}
      className="relative scroll-mt-20 border-0"
    >
      <span className="absolute top-5 -left-5 size-2.5 rounded-full border-2 border-background bg-primary" />
      <AccordionTrigger className="hover:no-underline">
        <span className="flex min-w-0 flex-wrap items-center gap-2 pr-2">
          <Badge variant="outline">{decisionLabel(record.id)}</Badge>
          <span>{renderInline(record.title)}</span>
          {record.supersededBy && (
            <Badge variant="secondary">
              Superseded by {supersessionLabel(record.supersededBy)}
            </Badge>
          )}
        </span>
      </AccordionTrigger>
      <AccordionContent className="flex flex-col gap-4 pb-5">
        <div className="flex flex-wrap gap-1.5">
          {record.capabilities.map((capability) => (
            <Badge key={capability} variant="outline">
              {capability}
            </Badge>
          ))}
        </div>

        {record.context && (
          <div className="grid gap-1">
            <h4 className="m-0 text-sm font-semibold">Context</h4>
            <p className="m-0 text-sm text-muted-foreground">
              {renderInline(record.context)}
            </p>
          </div>
        )}

        <div className="grid gap-1">
          <h4 className="m-0 text-sm font-semibold">Decision</h4>
          <p className="m-0 text-sm">{renderInline(record.decision)}</p>
        </div>

        {record.alternatives && record.alternatives.length > 0 && (
          <div className="grid gap-2">
            <h4 className="m-0 text-sm font-semibold">
              Alternatives not chosen
            </h4>
            {record.alternatives.map((alternative) => (
              <div key={alternative.option} className="rounded-lg border p-3">
                <p className="m-0 text-sm font-medium">
                  {renderInline(alternative.option)}
                </p>
                <p className="m-0 mt-1 text-sm text-muted-foreground">
                  {renderInline(alternative.reason)}
                </p>
              </div>
            ))}
          </div>
        )}

        {record.consequences && (
          <div className="grid gap-1">
            <h4 className="m-0 text-sm font-semibold">Consequences</h4>
            <ul className="m-0 grid gap-1 pl-5 text-sm">
              {record.consequences.map((consequence) => (
                <li key={consequence}>{renderInline(consequence)}</li>
              ))}
            </ul>
          </div>
        )}

        {record.revisitTriggers && (
          <div className="grid gap-1">
            <h4 className="m-0 text-sm font-semibold">Revisit triggers</h4>
            <ul className="m-0 grid gap-1 pl-5 text-sm">
              {record.revisitTriggers.map((trigger) => (
                <li key={trigger}>{renderInline(trigger)}</li>
              ))}
            </ul>
          </div>
        )}

        {record.originChange && (
          <p className="m-0 text-xs text-muted-foreground">
            Origin Change: {renderInline(record.originChange)}
          </p>
        )}
      </AccordionContent>
    </AccordionItem>
  );
}
