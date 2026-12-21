"use client";
import { ChevronsUpDown, FileUp, LogOut, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { ClubCrest } from "@/components/ui/club-crest";
import { Logo } from "./logo";
import { NAV } from "./nav";

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center border-b border-line px-5">
        <Link href="/" onClick={onNavigate}><Logo /></Link>
      </div>
      <SaveSwitcher onNavigate={onNavigate} />
      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Main">
        <p className="mb-2 px-2 text-[0.62rem] font-semibold uppercase tracking-[0.18em] text-mist">Media centre</p>
        <ul className="space-y-0.5">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  onClick={onNavigate}
                  className={`group relative flex items-center gap-3 px-2.5 py-2 text-[0.84rem] transition-colors ${
                    active ? "bg-panel-2 text-chalk" : "text-fog hover:bg-panel-2/60 hover:text-chalk"
                  }`}
                >
                  {active && <span className="absolute inset-y-1 left-0 w-0.5 bg-pitch-400" />}
                  <Icon className={`size-4 ${active ? "text-pitch-300" : "text-mist group-hover:text-fog"}`} />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <Profile />
    </div>
  );
}

function SaveSwitcher({ onNavigate }: { onNavigate?: () => void }) {
  const { save, saves, selectSave } = useTouchline();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div ref={ref} className="relative border-b border-line p-3">
      <p className="mb-1.5 px-2 text-[0.62rem] font-semibold uppercase tracking-[0.18em] text-mist">Active save</p>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 border border-line bg-panel-2 px-2.5 py-2 text-left transition-colors hover:border-line-strong"
        aria-expanded={open}
      >
        {save ? <ClubCrest name={save.clubName} uid={save.importedFrom?.clubUid} short={save.clubShort} colors={save.clubColors} size={26} /> : <div className="size-[26px] border border-dashed border-line-strong" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-chalk">{save?.clubName ?? "No save yet"}</span>
          <span className="block truncate text-[0.7rem] text-fog">{save ? `${save.shared ? "Read only · " : ""}${save.season} · ${save.league}` : "Create one to begin"}</span>
        </span>
        <ChevronsUpDown className="size-4 text-mist" />
      </button>
      {open && (
        <div className="fade-in absolute inset-x-3 top-full z-30 mt-1 border border-line-strong bg-panel-2 shadow-2xl shadow-black/50">
          <ul className="max-h-64 overflow-y-auto py-1">
            {saves.map((s) => (
              <li key={s.id}>
                <button
                  onClick={() => { selectSave(s.id); setOpen(false); onNavigate?.(); }}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-panel-3 ${s.id === save?.id ? "text-chalk" : "text-fog"}`}
                >
                  <ClubCrest name={s.clubName} uid={s.importedFrom?.clubUid} short={s.clubShort} colors={s.clubColors} size={18} />
                  <span className="min-w-0 flex-1 truncate">{s.name}</span>
                  {s.shared && <span className="text-[0.65rem] text-mist">Shared</span>}
                  {s.id === save?.id && <span className="size-1.5 rounded-full bg-pitch-300" />}
                </button>
              </li>
            ))}
          </ul>
          <button
            onClick={() => { setOpen(false); onNavigate?.(); router.push("/saves/new"); }}
            className="flex w-full items-center gap-2 border-t border-line px-3 py-2.5 text-sm text-pitch-200 hover:bg-panel-3"
          >
            <Plus className="size-4" /> New save
          </button>
          <button
            onClick={() => { setOpen(false); onNavigate?.(); router.push("/saves/import"); }}
            className="flex w-full items-center gap-2 border-t border-line px-3 py-2.5 text-sm text-pitch-200 hover:bg-panel-3"
          >
            <FileUp className="size-4" /> Import .fm save
          </button>
        </div>
      )}
    </div>
  );
}

function Profile() {
  const { save, session, mode, signOut } = useTouchline();
  const name = session?.user.email?.split("@")[0] ?? save?.managerName ?? "Manager";
  const initials = name.split(/[\s._-]+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <div className="flex items-center gap-3 border-t border-line px-4 py-3.5">
      <div className="grid size-8 place-items-center bg-pitch-700 text-xs font-bold text-pitch-100">{initials}</div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-chalk">{name}</p>
        <p className="truncate text-[0.7rem] text-fog">{mode === "demo" ? "Demo mode" : session?.user.email}</p>
      </div>
      {mode === "supabase" && (
        <button onClick={signOut} className="text-mist hover:text-chalk" aria-label="Sign out" title="Sign out">
          <LogOut className="size-4" />
        </button>
      )}
    </div>
  );
}
