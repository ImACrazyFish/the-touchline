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
