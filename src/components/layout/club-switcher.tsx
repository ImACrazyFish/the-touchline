"use client";
import { Loader2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useMemo } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { SyncWithFm } from "@/components/saves/fm-sync";
import { ClubCrest } from "@/components/ui/club-crest";
import { careers } from "@/lib/league-hub";

/** Pages about one thing of one club: there is nothing to show there for another club. */
const DETAIL = /^\/(newsroom|players|documentary)\/[^/]+/;

/** Switch club and stay on the same section: from a story of one club you go to the other club's newsroom. */
export function useSwitchClub() {
  const { selectSave } = useTouchline();
  const router = useRouter();
  const path = usePathname();
  return useCallback((id: string) => {
    const detail = path.match(DETAIL);
    if (detail) router.push(`/${detail[1]}`);
    return selectSave(id);
  }, [path, router, selectSave]);
}

/** The managers' clubs in the FM save you are in, one tap apart, at the top of every page. */
export function ClubBar() {
  const { save, saves, switchingTo } = useTouchline();
  const switchClub = useSwitchClub();
  const career = useMemo(() => careers(saves).find((c) => c.clubs.some((m) => m.save?.id === save?.id)), [saves, save?.id]);
  if (!save || !career || career.clubs.length < 2) return null;
  const missing = career.clubs.filter((m) => !m.save);
  const picked = switchingTo ?? save.id;

  return (
    <div className="border-b border-line bg-panel/60 px-4 py-2.5 md:px-8">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="Club you are reading about" className="-mx-1 flex min-w-0 max-w-full gap-2 overflow-x-auto px-1">
          {career.clubs.map((m) => (m.save ? (
            <button key={m.id} type="button" onClick={() => { if (m.id !== picked) void switchClub(m.id); }} aria-pressed={m.id === picked}
              className={`flex shrink-0 items-center gap-2.5 border px-3 py-1.5 text-left transition-colors ${m.id === picked ? "border-pitch-500 bg-pitch-800/50" : "border-line hover:border-line-strong hover:bg-panel-2"}`}>
              {switchingTo === m.id ? <Loader2 className="size-[22px] animate-spin text-pitch-300" /> : <ClubCrest name={m.clubName} uid={m.clubUid} short={m.save.clubShort} colors={m.save.clubColors} size={22} />}
              <span className="min-w-0">
                <span className={`block max-w-40 truncate text-[0.82rem] font-medium leading-tight ${m.id === picked ? "text-chalk" : "text-fog"}`}>{m.clubName}</span>
                <span className="block max-w-40 truncate text-[0.68rem] leading-tight text-mist">{m.managerName}</span>
              </span>
            </button>
          ) : (
            <div key={m.id} className="flex shrink-0 items-center gap-2.5 border border-dashed border-line px-3 py-1.5">
              <span className="opacity-50"><ClubCrest name={m.clubName} uid={m.clubUid} size={22} /></span>
              <span className="min-w-0">
                <span className="block max-w-40 truncate text-[0.82rem] leading-tight text-mist">{m.clubName}</span>
                <span className="block text-[0.68rem] leading-tight text-mist">Not added yet</span>
              </span>
            </div>
          )))}
        </div>
        {missing.length > 0 && <SyncWithFm label={missing.length === 1 ? `Add ${missing[0].clubName}` : "Add the missing clubs"} onDone={() => undefined} />}
      </div>
    </div>
  );
}
