"use client";
import { PenLine } from "lucide-react";
import { Fixtures, Hero, LatestNews, LeagueSnapshot, RecentResults, Storylines, TransferRumours } from "@/components/dashboard/widgets";
import { SyncWithFm } from "@/components/saves/fm-sync";
import { useTouchline } from "@/components/providers/touchline";
import { ButtonLink } from "@/components/ui/button";

export default function DashboardPage() {
  const { canEdit } = useTouchline();
  return (
    <div className="fade-in space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-y-3">
        <p className="kicker">Dashboard</p>
        <div className="flex gap-2">
          <SyncWithFm />
          {canEdit && <ButtonLink href="/newsroom?new=1" variant="secondary" icon={<PenLine className="size-4" />}>Log an event</ButtonLink>}
        </div>
      </div>
      <Hero />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <LatestNews />
          <div className="grid gap-6 md:grid-cols-2">
            <RecentResults />
            <Fixtures />
          </div>
        </div>
        <div className="space-y-6">
          <Storylines />
          <LeagueSnapshot />
          <TransferRumours />
        </div>
      </div>
    </div>
  );
}
