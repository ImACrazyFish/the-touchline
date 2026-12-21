-- Every competition of the current season read from the .fm save: tables (one per group) and all matches.
alter table public.saves add column if not exists competitions jsonb; -- [{key, name, isLeague, tables: [{rows}], matches: [...]}]
