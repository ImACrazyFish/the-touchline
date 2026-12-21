-- .fm save import: the real league table and import info on the save, and a key on imported
-- events so importing a newer copy of the same save only adds what is new.

alter table public.saves add column if not exists league_table jsonb; -- [{club, played, won, drawn, lost, gf, ga, points}]
alter table public.saves add column if not exists imported_from jsonb; -- {game, build, importedAt}

alter table public.events add column if not exists external_key text;
create unique index if not exists events_save_external_key_idx on public.events (save_id, external_key) where external_key is not null;
