"use client";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Badge, PageHeader, Panel } from "@/components/ui/panel";

/** Clearly labelled placeholder for sections planned in a later phase. No dead buttons. */
export function ComingSoon({ kicker, title, description, phase, features, children }: {
  kicker: string; title: string; description: string; phase: string; features: string[]; children?: ReactNode;
}) {
  return (
    <div className="fade-in space-y-8">
      <PageHeader kicker={kicker} title={title} description={description} />
      <Panel>
        <div className="grid gap-8 p-6 md:grid-cols-2 md:p-8">
          <div>
            <Badge tone="amber">Arriving in {phase}</Badge>
            <h2 className="headline mt-4 text-2xl font-semibold">What this section will do</h2>
            <ul className="mt-4 space-y-2 text-sm text-fog">
              {features.map((f) => <li key={f} className="flex gap-2"><span className="mt-2 size-1 shrink-0 bg-pitch-400" />{f}</li>)}
            </ul>
            <p className="mt-6 text-sm text-fog">It will read from the same event history as the newsroom, so everything you log now will already be available to it.</p>
            <ButtonLink href="/newsroom?new=1" className="mt-6">Log an event in the newsroom</ButtonLink>
          </div>
          <div>{children}</div>
        </div>
      </Panel>
    </div>
  );
}
