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
