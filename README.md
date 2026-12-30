# THE TOUCHLINE

AI football journalism for your Football Manager save. Log what happens in your career, and THE TOUCHLINE's newsroom turns it into match reports, transfer stories and features that remember everything that came before.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000. With no keys set the app runs in **demo mode**: a fictional sample save (Kingsbridge Athletic) is loaded, data is stored in your browser, and stories come from a built-in template writer. A banner at the top says so.

## Turn on the real thing

Copy `.env.example` to `.env.local` and fill in what you have. Each part works on its own.

### AI stories (Gemini, free, or OpenAI)

1. For free: create a Gemini key at aistudio.google.com/apikey and set `GEMINI_API_KEY`. The default model is Gemini Flash-Lite (about 15 requests a minute and 500 a day on the free tier); calls during a sync are spaced 4.5 seconds apart to stay inside it. A model that is retired or has no free allowance is skipped automatically. `GEMINI_MODEL` overrides the choice.
2. Or set `OPENAI_API_KEY` (needs credit; default model `gpt-6.1-terra`, `OPENAI_MODEL` overrides). If both keys are set, Gemini wins.
3. Restart `npm run dev`, or redeploy on Vercel. My Save Settings has a "Test connection" button that says exactly what is wrong if the key fails.

When an AI call fails (bad key, no credit, daily limit, timeout), the built-in writer writes the story instead and the app shows the reason once, so stories never go missing. Keys are only read on the server and never reach the browser.

### Database (Supabase)

Without it, saves live in one browser. With it, your clubs are in the database and any device you link can show them. There is no login either way.

1. Create a free project at supabase.com.
2. In the SQL editor, paste all of `supabase/setup.sql` and run it. It creates every table with Row Level Security. (An existing database: run only the newer files in `supabase/migrations/`, in order.)
3. Under Authentication, add one user with "Auto confirm user" on, and switch off new sign-ups, so strangers can't use your AI quota.
4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the older `NEXT_PUBLIC_SUPABASE_ANON_KEY` works too). Never the secret key: the build refuses it.
5. Restart, or redeploy on Vercel; the values are built in.
6. Run `supabase/recover-link.sql` with that user's email address. The answer is your private link: open it once in your browser.

**How a browser gets in.** The database only answers to a browser that is linked to your clubs (a Supabase session the browser keeps and renews by itself). Another device is linked by opening the private link from My Save Settings there once; its key sits behind the `#`, which is never sent to a server. "Replace the link" makes the old link and all other devices stop working. A browser that isn't linked keeps its own saves, says so in a bar at the top, and gets the built-in writer instead of your AI quota. When it is linked later, its saves move along (`lib/store/move-browser-saves.ts`). Lost every linked browser and the link? `supabase/recover-link.sql` makes a new one.

**Old invites.** Until December 2026 there were accounts and league invites. People who joined then can still read those clubs, never change them; "Stop sharing" on the League hub ends that.

What stays on the device: the link to the `.fm` file for one-click sync, because a browser can't hand that to another computer.

After adding a migration, run `npm run db:bundle` to refresh `supabase/setup.sql`.

## Importing a Football Manager save

`/saves/import` reads an FM26 or FM27 `.fm` save in the browser and creates a save from it, or
brings an existing save up to date with a newer copy. It imports the managed club, manager,
in-game date, played results (as match events), upcoming fixtures, the real league table and a
"season so far" event with top scorers and key players.

The reading is done by [fmsave](https://github.com/rhiever/fmsave) (MIT), running in
[Pyodide](https://pyodide.org) inside a Web Worker (`public/fm-reader/`). The save file never
leaves the user's computer; the worker only downloads Pyodide from jsDelivr and fmsave from PyPI.
It also imports match details (player ratings, goals, assists, substitutions, player of the
match, team stats), transfers in and out, recent injuries and (FM27) live bids, then the
newsroom writes match reports, transfer and injury stories, a season round-up and fan reactions
by itself. "Sync with FM" (Chrome/Edge) re-reads the same file in one click and only adds what's new.
A multiplayer file holds several human managers: importing or syncing brings in all their clubs
(`components/saves/use-career-sync.ts`), each stored as a save of its own, and the bar at the top of
every page switches between them.
FM saves don't store competition, nation or league names, so the import asks once and remembers
them by the game's database ids.

## How it fits together

```
src/
  app/                    one folder per sidebar section, plus /api routes
  components/
    providers/touchline   app state: active save, events, articles, actions
    events/               EventComposer: one form for every kind of event
    newsroom/             StoryStudio (log/pick event -> draft), DraftDesk, cards
    dashboard/            dashboard widgets
  lib/
    types.ts              domain model (Save, SaveEvent, Article, ...)
    memory.ts             the save's memory: relevant past events + storylines
    stats-desk.ts         comparisons with earlier matches: runs, season bests, head-to-head, player tallies
    ai/prompt.ts          what the AI is told (facts locked, history included)
    ai/openai.ts          AI call (Gemini or OpenAI) with JSON output, validation, model fallback and error reasons
    ai/demo-writer.ts     offline writer used in demo mode (built like a real match report)
    ai/media.ts           prompts for the fan feed
    ai/demo-media.ts      offline fan writer
    store/                DataStore interface: local (demo) and Supabase backends
supabase/migrations/      database schema with RLS
```

**The event system is the backbone.** Every match, transfer, injury or bust-up is a `SaveEvent` in one history per save. The newsroom, match reports, transfer tracker, rivalries and the documentary timeline all read from it.

**Memory.** Before a story is written, `lib/memory.ts` scores every earlier event for relevance (same players, same clubs, rivals, unresolved issues like an unhappy player, recency) and detects running storylines (win streaks, derby results, league position). That context is sent with the new event, so a January transfer story about a striker remembers he complained about playing time in October. `lib/stats-desk.ts` adds verified comparisons ("a fourth straight win", "his seventh goal of the season", "their first clean sheet in six", the last meeting with the same opponent) and the next fixture, which both the AI and the offline writer build the story around.

**Fan reactions under every story.** The first time a story is opened, a feed of supporters, rivals, pundits and journalists reacting to it is written and kept with the story.

**Player profiles.** `/players` lists the squad; each player has a ratings trend, a career story, a timeline and every article that names him (`lib/players.ts`). The squad and its season totals are stored with the import info on the save, so no migration is needed.

**League hub.** `/league-hub` links the saves that came from one multiplayer `.fm` file (`lib/league-hub.ts`). "Sync with FM" reads the file once and imports or updates every human manager.

**League newspaper.** `/newspaper` prints one front page about every manager in a multiplayer save (`lib/newspaper/`): the biggest result, a line on each manager, the manager of the month race, and a report for every match between two managers. A new edition comes out after a sync once every manager is at the same in-game day. The edition's numbers are kept in a `documentary` event (`paper:<date>`), so it needs no migration.

**Share images.** `lib/share-card.ts` draws any story as a PNG in the browser, to copy, download or share: a poster, a match card, a transfer card or a newspaper front page, in square, portrait, phone story or whole-article size. It uses your own FM logos and stadium pictures when that folder is connected, or a picture you add. No AI image model is involved, so it costs nothing.

**Facts are locked.** The prompt marks scores, scorers, fees and dates as fixed, and tells the model not to name scorers when none were given.

## Status

- Phase 1: dashboard, navigation, saves (create, switch, edit, delete), settings, schema, demo data. Done.
- Phase 2 core: event system, newsroom (generate, another version, edit, save, delete, favourite, archive search), match reports, transfer storylines that develop step by step. Done.
- Phase 3: press conferences (removed in December 2026 at the owner's request; old press events stay in the history) and fan reactions (simulated feed from supporters, rivals, neutrals, journalists, former players and pundits, with mood filters, clearly labelled as fictional). Done.
- Phase 4: season documentary (a prologue plus three acts per season: July to October, November to January, February to June), written chapter by chapter from the imported save events, with rewrite and a cinematic reader. Act III reuses the Year in Review facts instead of writing its own season summary. Rivalries now have a heat score (FM rivalry level, recent meetings, close games, red cards, transfers between the clubs, press mentions), head-to-head by season, a rivalry timeline, and a "Write rivalry feature" button. Chapters and rivalry heat feed back into the AI memory, so new articles can refer to them. Done.

Chapters are stored as `documentary` events (externalKey `doc:<year>:<act>` or `doc:prologue`) plus an article from "The Touchline Films"; they are kept out of the newsroom and the Year in Review coverage.

Photos are free stock images from Unsplash; if they can't load, a pitch texture is shown instead. All clubs, players and publications in the demo are fictional.
