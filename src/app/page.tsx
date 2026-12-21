"use client";
import { PenLine } from "lucide-react";
import { Fixtures, Hero, LatestNews, LeagueSnapshot, RecentResults, Storylines, TransferRumours } from "@/components/dashboard/widgets";
import { ButtonLink } from "@/components/ui/button";

export default function DashboardPage() {
  return (
    <div className="fade-in space-y-6">
      <div className="flex items-center justify-between">
        <p className="kicker">Dashboard</p>
        <ButtonLink href="/newsroom?new=1" icon={<PenLine className="size-4" />}>Log an event</ButtonLink>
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
