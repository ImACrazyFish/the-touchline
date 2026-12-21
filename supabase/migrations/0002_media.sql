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
