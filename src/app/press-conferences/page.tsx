"use client";
import { ComingSoon } from "@/components/layout/coming-soon";
import { useTouchline } from "@/components/providers/touchline";

export default function PressConferencesPage() {
  const { events, save } = useTouchline();
  const lastMatch = events.find((e) => e.type === "match_result");
  return (
    <ComingSoon
      kicker="Press Conferences"
      title="Press conferences"
      phase="Phase 3"
      description="Step into the media room. Journalists ask about what has actually happened in your save, and you choose how to answer."
      features={[
        "Before match, after match, transfer, crisis, derby, European and trophy pressers",
        "Response styles: diplomatic, aggressive, honest, humorous, defensive",
        "An interactive interview, one question at a time",
        "Your answers are saved as events and can become headlines",
      ]}
    >
      <div className="border border-line bg-ink p-5">
        <p className="kicker mb-3">Preview of the media room</p>
        <p className="text-xs text-mist">Journalist · Matchday Gazette</p>
        <p className="headline mt-1 text-lg">
          {lastMatch && save ? `"${save.managerName.split(" ")[0]}, after ${lastMatch.title.toLowerCase()}, what's the mood in the dressing room?"` : `"What are your expectations for the season?"`}
        </p>
      </div>
    </ComingSoon>
  );
}
