import type { Article, Save, SaveEvent } from "../types";

// What turns a set of facts into a story, shared by the AI prompts and the built-in writer:
// the line between fact and invention, a small recurring cast per club, a different way into each
// story, and the memory of what earlier stories made up, so a quote in October can matter in March.
// Pure functions: they run the same in the browser and on the server.

/** The rule every AI writer in the app follows. The save knows results, not life: the writer adds the life. */
export const INVENTION = `WHAT IS FIXED, AND WHAT IS YOURS TO INVENT
The brief comes from a results database. It knows scores and names, but nothing about the people. Your job is to put the life in, so invent it, boldly and specifically.
INVENT FREELY, and state it with confidence:
- Quotes from the manager, players, opponents, coaches and supporters. Make them sound spoken: particular, a little unguarded, sometimes funny or irritated. Never generic ("we take it one game at a time").
- Scenes: the tunnel, the dressing room at half-time, the training ground on a wet Tuesday, the bus home, the bar across the road.
- How the goals and chances looked, the weather, the noise, a gesture on the touchline.
- Motives and tension: a player with a point to prove, a grudge between two sides, a senior player who stood up and spoke, doubt upstairs, a superstition, a promise made in pre-season.
- Small human details about players and what the result means in the town.
NEVER INVENT what the database would contradict:
- Results, scores, scorers, assists, league positions, cards, penalties, injuries, transfers, fees, contracts, sackings, awards, or any statistic or record.
- The minute or order of goals, a comeback or a late winner, unless the brief gives it.
- New names. Use the people and clubs in the brief and the LOCAL CAST; anyone else is a role ("a steward", "one senior player").
- An outcome for something still open. Unrest, ambition and transfer whispers stay whispers.
IN GOOD TASTE: players may share a name with real people, so conflict is about football (selection, form, pride, ambition). Nothing about crime, betting, doping, drink or drugs, affairs, illness, family tragedy, religion, politics or discrimination.`;

// ---- Seeded choice -----------------------------------------------------------------------

export function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

export type Picker = <T>(arr: T[]) => T;

/** Did an earlier story already use this line? The names in it may differ, so its start or its end is enough. */
const spent = (line: unknown, used: string) => typeof line === "string" && line.length > 40 && (used.includes(line.slice(0, 40)) || used.includes(line.slice(-40)));

/**
 * A small seeded chooser, so the same event always reads the same and a new variant reads differently.
 * Lines that already appear in `used` (the text of recent stories) are passed over while there is something fresh.
 */
export function chooser(seed: number, used = ""): Picker {
  let a = seed | 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
  return <T,>(arr: T[]): T => {
    const fresh = used ? arr.filter((x) => !spent(x, used)) : arr;
    const from = fresh.length ? fresh : arr;
    return from[next() % from.length];
  };
}

// ---- The local cast ------------------------------------------------------------------------

export interface Cast { kit: string; fan: string; bar: string }

const NAMES: { countries: string[]; first: string[]; last: string[] }[] = [
  { countries: ["Netherlands", "Belgium"], first: ["Henk", "Ria", "Joop", "Wil", "Toos", "Cor"], last: ["Verhagen", "Kuipers", "Brouwers", "Schouten", "Maassen", "Hoekstra"] },
  { countries: ["Luxembourg"], first: ["Jempi", "Marie-Josée", "Nico", "Josiane", "Fränz", "Romain"], last: ["Weber", "Kremer", "Schmit", "Thill", "Reuter", "Hoffmann"] },
  { countries: ["Germany", "Austria", "Switzerland"], first: ["Uwe", "Heidi", "Manfred", "Renate", "Jürgen", "Gisela"], last: ["Krause", "Brandt", "Vogel", "Lorenz", "Pohl", "Seidel"] },
  { countries: ["Serbia", "Croatia", "Bosnia and Herzegovina", "Montenegro", "Slovenia", "North Macedonia"], first: ["Dragan", "Milena", "Zoran", "Ljiljana", "Goran", "Vesna"], last: ["Ilić", "Marković", "Savić", "Babić", "Tomić", "Kostić"] },
  { countries: ["France", "Monaco"], first: ["Gérard", "Monique", "Alain", "Sylvie", "Bernard", "Chantal"], last: ["Lefort", "Marchand", "Perrin", "Colin", "Vasseur", "Renaud"] },
  { countries: ["Spain", "Argentina", "Mexico", "Colombia", "Chile", "Uruguay"], first: ["Paco", "Carmen", "Manolo", "Pilar", "Julián", "Lola"], last: ["Ortega", "Molina", "Cano", "Vidal", "Prieto", "Rojas"] },
  { countries: ["Italy", "San Marino"], first: ["Gino", "Franca", "Sandro", "Ornella", "Beppe", "Rosa"], last: ["Galli", "Rinaldi", "Sala", "Fontana", "Moretti", "Testa"] },
  { countries: ["Portugal", "Brazil"], first: ["Zé", "Fátima", "Armando", "Lurdes", "Tino", "Graça"], last: ["Pinto", "Moreira", "Barros", "Teixeira", "Lopes", "Matos"] },
  { countries: ["Iceland", "Norway", "Sweden", "Denmark", "Finland", "Faroe Islands"], first: ["Sven", "Inga", "Gunnar", "Astrid", "Leif", "Birgit"], last: ["Lund", "Holm", "Berg", "Dahl", "Nygaard", "Strand"] },
];
const DEFAULT_NAMES = { first: ["Ken", "Maureen", "Alf", "Sheila", "Terry", "Dot"], last: ["Pickering", "Marsh", "Tully", "Bowen", "Hargreaves", "Finch"] };

/** Three invented locals who belong to this club for as long as the save lives. */
export function storyCast(save: Pick<Save, "id" | "country">): Cast {
  const pool = NAMES.find((n) => n.countries.includes(save.country)) ?? DEFAULT_NAMES;
  const h = Math.abs(hash(save.id));
  const name = (i: number) => `${pool.first[(h + i) % pool.first.length]} ${pool.last[(Math.floor(h / 7) + i * 2) % pool.last.length]}`;
  return { kit: name(0), fan: name(1), bar: name(2) };
}

export function castBrief(save: Save): string {
  const c = storyCast(save);
  return `LOCAL CAST (invented regulars at ${save.clubName}; use at most one per story, only when it helps): ${c.kit}, the long-serving kit man or kit lady; ${c.fan}, a season-ticket holder of forty years; ${c.bar}, who runs the bar across from the ground.`;
}

// ---- A different way into every story ---------------------------------------------------------

const OPENINGS = {
  match: [
    "Open in the dressing room minutes after the final whistle: what was said, who was silent.",
    "Open on one gesture on the touchline that gave the manager away.",
    "Open on the player who decided it (or could have), alone for a moment on the pitch.",
    "Open with a quote so good it has to come first, then explain what provoked it.",
    "Open in the stands or the bar across the road, with someone who has seen it all before.",
    "Open earlier in the week, on a training-ground moment that explains what happened on the day.",
    "Open in the tunnel before kick-off, with the tension between the two sides.",
    "Open on the decisive goal in slow motion, then pull back to what it means.",
  ],
  transfer: [
    "Open on the phone call or the car journey that settled it.",
    "Open on the player's first (or last) morning at the training ground.",
    "Open with what the player told friends or team-mates about the move.",
    "Open in the manager's office, with the conversation that mattered.",
    "Open on the supporters' reaction, split down the middle.",
  ],
  other: [
    "Open on a small scene that holds the whole story.",
    "Open with a quote from someone who was in the room.",
    "Open on the moment the news went round the building.",
    "Open on an ordinary day at the club that turned out not to be ordinary.",
  ],
};

const HEARTS = [
  "one player's point to prove", "the manager's gamble and what it cost in sleep", "a dressing room deciding what kind of team it is",
  "pride: who has it, who lost it", "a quiet disagreement about how this team should play", "a town that wants to believe and is afraid to",
  "a senior player pulling the younger ones along", "something said in public that people inside the club noticed", "the cost of expectation",
  "an old score between the two sides, or between a player and his critics",
];

/** An opening and a theme for this story, so fifteen stories in one sync don't all start the same way. */
export function storySpark(event: Pick<SaveEvent, "id" | "title" | "match" | "transfer">, variant = 0, feature = false): string {
  const pick = chooser(hash(event.id + event.title) + variant * 7919 + (feature ? 104729 : 0));
  const kind = event.match ? "match" : event.transfer ? "transfer" : "other";
  return `STORY IDEA (a suggestion: replace it if the facts offer something stronger): ${pick(OPENINGS[kind])} Let the piece be about ${pick(HEARTS)}.`;
}

// ---- What earlier stories made up ----------------------------------------------------------------

/** The paragraphs of a story in which people speak: the part no database remembers. */
export function storyExcerpt(body: string, max = 420): string {
  const text = body.split(/\n{2,}/).filter((p) => /["“][^"”]{12,}["”]/.test(p)).slice(0, 2).join(" ").trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(...[". ", ".\" ", ".” ", "? ", "! "].map((s) => { const i = cut.lastIndexOf(s); return i < 0 ? -1 : i + s.trimEnd().length; }));
  return end > max / 3 ? cut.slice(0, end) : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

/** Earlier stories worth picking up in a new one: same people or clubs first, then the most recent. */
export function storyThreads(save: Pick<Save, "clubName">, articles: Article[], incoming: Partial<SaveEvent>, limit = 4): string[] {
  const names = new Set([...(incoming.players ?? []), ...(incoming.clubs ?? [])].filter((n) => n !== save.clubName));
  return articles
    .filter((a) => !incoming.date || a.publishedAt <= incoming.date)
    .map((a) => ({ a, excerpt: storyExcerpt(a.body), shared: a.tags.filter((t) => names.has(t)).length }))
    .filter((x) => x.excerpt)
    .sort((x, y) => Math.min(y.shared, 2) - Math.min(x.shared, 2) || y.a.publishedAt.localeCompare(x.a.publishedAt) || y.a.createdAt.localeCompare(x.a.createdAt))
    .slice(0, limit)
    .sort((x, y) => x.a.publishedAt.localeCompare(y.a.publishedAt))
    .map(({ a, excerpt }) => `${a.publishedAt}, "${a.headline.slice(0, 160)}": ${excerpt}`);
}

/** The text of the latest stories, so the built-in writer doesn't use the same line twice in a row. */
export function recentText(articles: Article[], date?: string, limit = 10): string {
  return articles
    .filter((a) => !date || a.publishedAt <= date)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit).map((a) => a.body).join("\n\n").slice(0, 60_000);
}
