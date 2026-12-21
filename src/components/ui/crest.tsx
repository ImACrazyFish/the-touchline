/** Neutral, generated club crest: a shield in the club's colours with its short code. */
export function Crest({ short, colors = ["#1f5c3f", "#e8e4d8"], size = 40 }: { short: string; colors?: [string, string] | string[]; size?: number }) {
  const [a, b] = colors;
  return (
    <svg width={size} height={size * 1.15} viewBox="0 0 40 46" aria-hidden className="shrink-0">
      <path d="M20 1 L38 6 V22 C38 34 30 41 20 45 C10 41 2 34 2 22 V6 Z" fill={a} stroke={b} strokeWidth="1.5" />
      <path d="M20 1 L38 6 V14 H2 V6 Z" fill={b} opacity="0.18" />
      <text x="20" y="29" textAnchor="middle" fontSize="10.5" fontWeight="700" fill={b} fontFamily="ui-sans-serif, system-ui" letterSpacing="0.5">
        {short.slice(0, 3).toUpperCase()}
      </text>
    </svg>
  );
}

export function shortFor(name: string) {
  const words = name.replace(/[^A-Za-z\s]/g, "").split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0] + (words[2]?.[0] ?? words[1][1] ?? "")).toUpperCase();
  return name.slice(0, 3).toUpperCase();
}

/** Deterministic colour pair for opponent crests. */
export function colorsFor(name: string): [string, string] {
  const palette: [string, string][] = [
    ["#7a1f2b", "#f1e6d8"], ["#1d3b6e", "#e9eef7"], ["#2b2b2b", "#e8c547"], ["#5a2a6e", "#efe7f3"],
    ["#a34a1c", "#f6eadf"], ["#0f5c63", "#e2f2f2"], ["#38423b", "#d8dfd9"], ["#8c1d1d", "#ffffff"],
  ];
  let h = 0;
  for (const c of name) h = (h * 33 + c.charCodeAt(0)) | 0;
  return palette[Math.abs(h) % palette.length];
}
