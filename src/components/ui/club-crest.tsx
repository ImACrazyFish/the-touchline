"use client";
import { useClubLogo, useCompetitionLogo } from "@/components/providers/graphics";
import { Crest, colorsFor, shortFor } from "./crest";

/**
 * A club's crest: its real logo from the user's own FM logo pack when that folder is connected,
 * otherwise the neutral generated shield.
 */
export function ClubCrest({ name, uid, short, colors, size = 40 }: { name: string; uid?: number | null; short?: string; colors?: [string, string] | string[]; size?: number }) {
  const logo = useClubLogo(name, uid);
  if (logo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logo} alt="" width={size} height={size * 1.15} className="shrink-0 object-contain" style={{ width: size, height: size * 1.15 }} />;
  }
  return <Crest short={short || shortFor(name)} colors={colors ?? colorsFor(name)} size={size} />;
}

/** A competition's logo from the user's pack, or nothing. */
export function CompetitionLogo({ name, size = 28 }: { name: string; size?: number }) {
  const logo = useCompetitionLogo(name);
  if (!logo) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={logo} alt="" className="shrink-0 object-contain" style={{ width: size, height: size }} />;
}
