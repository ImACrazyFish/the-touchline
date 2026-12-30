"use client";
import { FlaskConical, ImageIcon, Link2Off, Menu, PenOff, PlusCircle, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useGraphics } from "@/components/providers/graphics";
import { useTouchline } from "@/components/providers/touchline";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/panel";
import { ClubBar } from "./club-switcher";
import { Logo } from "./logo";
import { Sidebar } from "./sidebar";

export function AppShell({ children }: { children: ReactNode }) {
  const { ready, unlinked, save, mode, status, moving, loadError, aiIssue } = useTouchline();
  const [drawer, setDrawer] = useState(false);
  const path = usePathname();

  const saveOptional = path.startsWith("/saves") || path.startsWith("/settings") || path.startsWith("/open");

  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-line bg-panel lg:block">
        <Sidebar />
      </aside>

      {/* Mobile header + drawer */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-ink/90 px-4 backdrop-blur lg:hidden">
        <Logo />
        <button onClick={() => setDrawer(true)} className="text-fog hover:text-chalk" aria-label="Open menu"><Menu className="size-5" /></button>
      </header>
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setDrawer(false)} />
          <aside className="fade-in absolute inset-y-0 left-0 w-72 border-r border-line bg-panel">
            <button onClick={() => setDrawer(false)} className="absolute right-3 top-5 text-fog hover:text-chalk" aria-label="Close menu"><X className="size-5" /></button>
            <Sidebar onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      )}

      {!ready || loadError ? null : unlinked ? (
        <div className="flex items-start gap-2 border-b border-draw/40 bg-draw/5 px-4 py-2 text-xs text-chalk md:px-8" role="status">
          <Link2Off className="mt-0.5 size-3.5 shrink-0 text-draw" />
          <span>
            <strong className="font-semibold">This browser isn&apos;t linked to your clubs.</strong>{" "}
            You see only what this browser keeps itself, which may be an old copy, and the AI doesn&apos;t write here. Your clubs and stories are safe: open your private link here once. You find it under My Save Settings on a device that shows your clubs.
          </span>
        </div>
      ) : (mode === "demo" || !status.ai) && (
        <div className="flex items-center gap-2 border-b border-pitch-700/60 bg-pitch-900/60 px-4 py-2 text-xs text-pitch-100 md:px-8">
          <FlaskConical className="size-3.5 shrink-0 text-pitch-300" />
          <span>
            <strong className="font-semibold">{mode === "demo" ? "Demo mode." : "No AI key yet."}</strong>{" "}
            {mode === "demo" ? "Saves are stored in this browser and use fictional sample data. " : ""}
            {!status.ai ? "Stories are written by the built-in writer until an AI key (GEMINI_API_KEY, free, or OPENAI_API_KEY) is added." : `AI stories are live${status.provider === "gemini" ? " (Google Gemini)" : ""}.`}
          </span>
        </div>
      )}

      {aiIssue && (
        <div className="flex items-start gap-2 border-b border-draw/40 bg-draw/5 px-4 py-2 text-xs text-chalk md:px-8" role="status">
          <PenOff className="mt-0.5 size-3.5 shrink-0 text-draw" />
          <span><strong className="font-semibold">The AI didn&apos;t write your last story, the built-in writer did.</strong> {aiIssue} <Link href="/settings" className="underline underline-offset-2 hover:text-pitch-200">Test the connection</Link></span>
        </div>
      )}

      <GraphicsPaused />

      {ready && !loadError && <ClubBar />}

      <main className="mx-auto w-full max-w-[1400px] px-4 py-6 md:px-8 md:py-10">
        {ready && loadError && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border border-loss/40 bg-loss/5 px-5 py-4 text-sm text-chalk" role="alert">
            <p className="max-w-3xl">{loadError}</p>
            <Button variant="secondary" onClick={() => window.location.reload()}>Try again</Button>
          </div>
        )}
        {!ready ? (
          <LoadingState moving={moving} />
        ) : !save && loadError ? null : !save && !saveOptional ? (
          <div className="border border-line bg-panel">
            <EmptyState
              icon={<PlusCircle className="size-5" />}
              title="Start your first save"
              body="Import your Football Manager save, or fill in your club and manager yourself. The newsroom will start covering your career."
              action={<div className="flex flex-wrap justify-center gap-2"><ButtonLink href="/saves/import">Import .fm save</ButtonLink><ButtonLink href="/saves/new" variant="secondary">Create a save</ButtonLink></div>}
            />
          </div>
        ) : (
          children
        )}
      </main>
    </div>
  );
}

function LoadingState({ moving }: { moving: string | null }) {
  return (
    <div className="space-y-6" aria-busy>
      {moving && (
        <div className="border border-line bg-panel px-5 py-4 text-sm" role="status">
          <p className="text-chalk">{moving}</p>
          <p className="mt-1 text-fog">This happens once. Keep this page open until it&apos;s done.</p>
        </div>
      )}
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-56 w-full" />
      <div className="grid gap-6 md:grid-cols-3">
        <Skeleton className="h-40" /><Skeleton className="h-40" /><Skeleton className="h-40" />
      </div>
    </div>
  );
}

/**
 * Chrome forgets the graphics folder permission between visits unless "Allow on every visit" was
 * picked. It can only be asked again from a click, so offer that click on every page.
 */
function GraphicsPaused() {
  const { state, regrant } = useGraphics();
  if (state !== "needs-permission") return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-pitch-700/60 bg-pitch-900/60 px-4 py-2 text-xs text-pitch-100 md:px-8" role="status">
      <ImageIcon className="size-3.5 shrink-0 text-pitch-300" />
      <span>Your FM logos and stadium pictures are paused: the browser wants your OK to read the graphics folder again.</span>
      <button onClick={() => void regrant()} className="font-semibold underline underline-offset-2 hover:text-chalk">Show them</button>
      <span className="text-pitch-300/80">Pick &quot;Allow on every visit&quot; so it stays on.</span>
    </div>
  );
}
