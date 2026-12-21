-- THE TOUCHLINE: the whole database for a NEW Supabase project. Paste it into the SQL editor and press Run.
-- Generated from supabase/migrations by `npm run db:bundle`. Don't edit this file by hand.
-- All or nothing: if anything fails, nothing is changed.

begin;

-- ==== 0001_init.sql ====
-- THE TOUCHLINE: initial schema
-- Every row belongs to a user (user_id) and, except profiles, to a save.
-- Row Level Security makes sure each user can only ever see their own data.

create extension if not exists "pgcrypto";

-- Users -----------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  active_save_id uuid,
  created_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name) values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));
  return new;
end; $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Saves -----------------------------------------------------------------------
create table public.saves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  club_name text not null,
  club_short text not null default '',
  club_colors text[] not null default array['#1f5c3f', '#e8e4d8'],
  country text not null,
  league text not null,
  manager_name text not null,
  season text not null,
  current_date_ingame date not null,
  reputation text not null,
  style text not null,
  rivals text[] not null default '{}',
  transfer_budget bigint not null default 0,
  wage_budget bigint not null default 0,
  league_position int not null default 1,
  league_size int not null default 20,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  save_id uuid not null references public.saves (id) on delete cascade,
  name text not null,
  short_name text,
  country text,
  league text,
  is_user_club boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.managers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  save_id uuid not null references public.saves (id) on delete cascade,
  name text not null,
  club_id uuid references public.clubs (id) on delete set null,
  is_user_manager boolean not null default false,
  appointed_on date,
  created_at timestamptz not null default now()
);

-- Events: the shared history every feature reads from -------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  save_id uuid not null references public.saves (id) on delete cascade,
  type text not null,
  title text not null,
  description text,
  event_date date not null,
  players text[] not null default '{}',
  clubs text[] not null default '{}',
  importance smallint not null default 1 check (importance between 1 and 3),
  match jsonb,
  transfer jsonb,
  created_at timestamptz not null default now()
);
create index events_save_date_idx on public.events (save_id, event_date desc);
create index events_players_idx on public.events using gin (players);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  save_id uuid not null references public.saves (id) on delete cascade,
  event_id uuid references public.events (id) on delete cascade,
  match_date date not null,
  home_team text not null,
  away_team text not null,
  home_score int not null,
  away_score int not null,
  competition text not null,
  scorers text[] not null default '{}',
  red_cards text[] not null default '{}',
  injuries text[] not null default '{}',
  key_events text,
  tactical_context text,
  manager_comments text,
  created_at timestamptz not null default now()
);

create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  save_id uuid not null references public.saves (id) on delete cascade,
  event_id uuid references public.events (id) on delete cascade,
  storyline_id uuid, -- groups a developing story: interest -> bid -> medical -> done
  player text not null,
  age int,
  position text,
  from_club text not null,
  to_club text not null,
  fee bigint,
  contract text,
  status text,
  created_at timestamptz not null default now()
);

create table public.fixtures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  save_id uuid not null references public.saves (id) on delete cascade,
  fixture_date date not null,
  opponent text not null,
  venue char(1) not null check (venue in ('H', 'A')),
  competition text not null
);

-- Media -----------------------------------------------------------------------
create table public.articles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  save_id uuid not null references public.saves (id) on delete cascade,
  event_id uuid references public.events (id) on delete set null,
  headline text not null,
  subheadline text not null default '',
  body text not null,
  journalist text not null,
  publication text not null,
  published_at date not null,
  category text not null,
  tags text[] not null default '{}',
  favourite boolean not null default false,
  saved boolean not null default true,
  source text not null default 'ai',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index articles_save_idx on public.articles (save_id, published_at desc);

create table public.press_conferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  save_id uuid not null references public.saves (id) on delete cascade,
  event_id uuid references public.events (id) on delete set null,
  kind text not null, -- pre_match, post_match, transfer, crisis, derby, europe, trophy
  response_style text,
  transcript jsonb not null default '[]', -- [{speaker, text}]
  held_on date not null,
  created_at timestamptz not null default now()
);

create table public.rivalries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  save_id uuid not null references public.saves (id) on delete cascade,
  rival_club text not null,
  intensity smallint not null default 3 check (intensity between 1 and 5),
  notes text,
  created_at timestamptz not null default now()
);

create table public.saved_stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  save_id uuid not null references public.saves (id) on delete cascade,
  article_id uuid not null references public.articles (id) on delete cascade,
  collection text not null default 'Favourites',
  created_at timestamptz not null default now(),
  unique (article_id, collection)
);

-- Row Level Security ------------------------------------------------------------
alter table public.profiles enable row level security;
create policy "own profile" on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());

do $$
declare t text;
begin
  alter table public.saves enable row level security;
  create policy "own rows" on public.saves for all using (user_id = auth.uid()) with check (user_id = auth.uid());

  -- Child tables: the row must be yours AND point at a save that is yours.
  foreach t in array array['clubs','managers','events','matches','transfers','fixtures','articles','press_conferences','rivalries','saved_stories']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid() and exists (select 1 from public.saves s where s.id = save_id and s.user_id = auth.uid()))', t);
  end loop;
end $$;

-- ==== 0002_media.sql ====
-- Phase 3: press conferences link to the event they were about; fan feeds.

alter table public.press_conferences add column if not exists topic_event_id uuid references public.events (id) on delete set null;

create table public.fan_feeds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  save_id uuid not null references public.saves (id) on delete cascade,
  event_id uuid references public.events (id) on delete set null,
  topic text not null,
  posts jsonb not null default '[]', -- [{author, handle, persona, mood, text, likes, reposts, minutesAgo}]
  source text not null default 'ai',
  created_at timestamptz not null default now()
);
create index fan_feeds_save_idx on public.fan_feeds (save_id, created_at desc);

alter table public.fan_feeds enable row level security;
create policy "own rows" on public.fan_feeds for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.saves s where s.id = save_id and s.user_id = auth.uid()));

-- ==== 0003_fm_import.sql ====
-- .fm save import: the real league table and import info on the save, and a key on imported
-- events so importing a newer copy of the same save only adds what is new.

alter table public.saves add column if not exists league_table jsonb; -- [{club, played, won, drawn, lost, gf, ga, points}]
alter table public.saves add column if not exists imported_from jsonb; -- {game, build, importedAt}

alter table public.events add column if not exists external_key text;
create unique index if not exists events_save_external_key_idx on public.events (save_id, external_key) where external_key is not null;

-- ==== 0004_competitions.sql ====
-- Every competition of the current season read from the .fm save: tables (one per group) and all matches.
alter table public.saves add column if not exists competitions jsonb; -- [{key, name, isLeague, tables: [{rows}], matches: [...]}]

-- ==== 0005_rivalries.sql ====
-- Phase 4: FM's own rivalry levels for the save's rivals, used by the rivalry tracker.
alter table public.saves add column if not exists rival_details jsonb; -- [{name, level, intensity}]

-- ==== 0006_accounts_and_leagues.sql ====
-- Accounts and sharing.
--  * Remembers per account what used to live in the browser: the active save and FM name book.
--  * Leagues: the owner of a multiplayer career shares its saves through an invite link.
--    Members can READ every save in the league. Only a save's owner can ever change it.
--  * Explicit grants: since 2026 new Supabase projects no longer expose new tables by themselves.

alter table public.profiles add column if not exists fm_names jsonb; -- {nations: {id: name}, competitions: {id: name}}

-- Leagues ---------------------------------------------------------------------
create table public.leagues (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now()
);
create index leagues_owner_idx on public.leagues (owner_id);

-- The invite code has its own table, so that only the owner can read it.
create table public.league_invites (
  league_id uuid primary key references public.leagues (id) on delete cascade,
  code text not null unique default replace(gen_random_uuid()::text, '-', '')
);

create table public.league_members (
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  club_uid bigint, -- the club this person manages in the .fm save (Save.importedFrom.clubUid)
  joined_at timestamptz not null default now(),
  primary key (league_id, user_id),
  unique (league_id, club_uid)
);
create index league_members_user_idx on public.league_members (user_id);

alter table public.saves add column if not exists league_id uuid references public.leagues (id) on delete set null;
create index if not exists saves_league_idx on public.saves (league_id);
create index if not exists saves_user_idx on public.saves (user_id);

-- Who may see what --------------------------------------------------------------
-- Security definer, so that the policies below don't trigger each other. In a schema the API doesn't expose.
create schema if not exists private;

create function private.my_league_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select league_id from public.league_members where user_id = (select auth.uid());
$$;

create function private.owned_league_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.leagues where owner_id = (select auth.uid());
$$;

create function private.shared_save_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.saves s
  join public.league_members m on m.league_id = s.league_id
  where m.user_id = (select auth.uid());
$$;

alter table public.leagues enable row level security;
alter table public.league_invites enable row level security;
alter table public.league_members enable row level security;

create policy "members see their leagues" on public.leagues for select to authenticated
  using (id in (select private.my_league_ids()));
create policy "owner renames" on public.leagues for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "owner stops sharing" on public.leagues for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy "owner sees the invite" on public.league_invites for select to authenticated
  using (league_id in (select private.owned_league_ids()));

create policy "members see each other" on public.league_members for select to authenticated
  using (league_id in (select private.my_league_ids()));
create policy "members edit themselves" on public.league_members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- You can leave, and the owner can remove others. The owner stays in until the league is deleted.
create policy "leave or be removed" on public.league_members for delete to authenticated
  using (
    (user_id = (select auth.uid()) and league_id not in (select private.owned_league_ids()))
    or (user_id <> (select auth.uid()) and league_id in (select private.owned_league_ids()))
  );

-- Saves: yours to change, and only shareable in a league you are in. Members read along.
drop policy "own rows" on public.saves;
create policy "own rows" on public.saves for all
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (league_id is null or league_id in (select private.my_league_ids())));
create policy "league reads" on public.saves for select to authenticated
  using (league_id in (select private.my_league_ids()));

do $$
declare t text;
begin
  foreach t in array array['clubs','managers','events','matches','transfers','fixtures','articles','rivalries','fan_feeds']
  loop
    execute format('create policy "league reads" on public.%I for select to authenticated using (save_id in (select private.shared_save_ids()))', t);
  end loop;
end $$;

-- Someone who leaves takes their own saves along, and someone who is removed can't walk back in with the old link.
create function private.after_member_left() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.saves set league_id = null where league_id = old.league_id and user_id = old.user_id;
  if auth.uid() is distinct from old.user_id then
    update public.league_invites set code = replace(gen_random_uuid()::text, '-', '') where league_id = old.league_id;
  end if;
  return old;
end; $$;
create trigger league_member_left after delete on public.league_members
  for each row execute function private.after_member_left();

-- Actions -------------------------------------------------------------------------
create function public.create_league(p_name text, p_display_name text, p_club_uid bigint, p_save_ids uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); lid uuid;
begin
  if me is null then raise exception 'Please sign in first.'; end if;
  if not exists (select 1 from public.saves where id = any (p_save_ids) and user_id = me) then
    raise exception 'There is no save of yours to share.';
  end if;
  insert into public.leagues (owner_id, name) values (me, p_name) returning id into lid;
  insert into public.league_invites (league_id) values (lid);
  insert into public.league_members (league_id, user_id, display_name, club_uid) values (lid, me, p_display_name, p_club_uid);
  update public.saves set league_id = lid where id = any (p_save_ids) and user_id = me;
  return lid;
end; $$;

-- What an invite is for, before you accept it. Needs the exact code.
create function public.league_preview(p_code text) returns table (id uuid, name text, invited_by text)
language sql stable security definer set search_path = '' as $$
  select l.id, l.name, m.display_name
  from public.league_invites i
  join public.leagues l on l.id = i.league_id
  join public.league_members m on m.league_id = l.id and m.user_id = l.owner_id
  where i.code = p_code and auth.uid() is not null;
$$;

create function public.join_league(p_code text, p_display_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); lid uuid;
begin
  if me is null then raise exception 'Please sign in first.'; end if;
  select league_id into lid from public.league_invites where code = p_code;
  if lid is null then raise exception 'This invite link no longer works. Ask for a new one.'; end if;
  insert into public.league_members (league_id, user_id, display_name) values (lid, me, p_display_name)
    on conflict (league_id, user_id) do nothing;
  return lid;
end; $$;

create function public.renew_league_invite(p_league_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare fresh text;
begin
  update public.league_invites set code = replace(gen_random_uuid()::text, '-', '')
    where league_id = p_league_id and league_id in (select private.owned_league_ids())
    returning code into fresh;
  if fresh is null then raise exception 'Only the owner of the league can do that.'; end if;
  return fresh;
end; $$;

-- Grants ----------------------------------------------------------------------------
-- Nothing in this app is readable without signing in. RLS above decides which rows.
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles, public.saves, public.clubs, public.managers, public.events, public.matches, public.transfers,
  public.fixtures, public.articles, public.press_conferences, public.rivalries, public.saved_stories, public.fan_feeds
  to authenticated;

revoke all on public.leagues, public.league_invites, public.league_members from authenticated;
grant select, delete on public.leagues to authenticated;
grant update (name) on public.leagues to authenticated;
grant select on public.league_invites to authenticated;
grant select, delete on public.league_members to authenticated;
grant update (display_name, club_uid) on public.league_members to authenticated;

revoke all on all functions in schema private from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.my_league_ids(), private.owned_league_ids(), private.shared_save_ids() to authenticated;

revoke all on function public.create_league(text, text, bigint, uuid[]), public.league_preview(text), public.join_league(text, text), public.renew_league_invite(uuid) from public, anon;
grant execute on function public.create_league(text, text, bigint, uuid[]), public.league_preview(text), public.join_league(text, text), public.renew_league_invite(uuid) to authenticated;

commit;
