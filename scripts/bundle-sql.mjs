// Joins supabase/migrations/*.sql into supabase/setup.sql: one file to paste into the
// Supabase SQL editor of a new project. Run `npm run db:bundle` after adding a migration.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const dir = new URL("../supabase/migrations/", import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const parts = files.map((f) => `-- ==== ${f} ====\n${readFileSync(new URL(f, dir), "utf8").trim()}\n`);
writeFileSync(new URL("../supabase/setup.sql", import.meta.url), `-- THE TOUCHLINE: the whole database for a NEW Supabase project. Paste it into the SQL editor and press Run.
-- Generated from supabase/migrations by \`npm run db:bundle\`. Don't edit this file by hand.
-- All or nothing: if anything fails, nothing is changed.

begin;

${parts.join("\n")}
commit;
`);
console.log(`supabase/setup.sql: ${files.length} migrations`);
