-- Migration 0014: Study Groups, Membership, Invite Join RPC & Non-Recursive Member RLS

create table if not exists public.study_groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  invite_code text not null unique check (char_length(trim(invite_code)) between 6 and 24),
  next_session_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_study_groups_owner
  on public.study_groups (owner_id);

create table if not exists public.study_group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  display_name text not null default 'Student Planner' check (char_length(trim(display_name)) between 1 and 100),
  joined_at timestamptz not null default now(),
  unique (group_id, user_id)
);

create index if not exists idx_study_group_members_user_group
  on public.study_group_members (user_id, group_id);

create index if not exists idx_study_group_members_group_id
  on public.study_group_members (group_id);

-- Security-definer helpers prevent RLS recursion while strictly verifying caller membership
create or replace function public.is_group_member(gid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.study_group_members m
    where m.group_id = gid
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_group_owner(gid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.study_group_members m
    where m.group_id = gid
      and m.user_id = (select auth.uid())
      and m.role = 'owner'
  );
$$;

revoke all on function public.is_group_member(uuid) from public, anon;
grant execute on function public.is_group_member(uuid) to authenticated;

revoke all on function public.is_group_owner(uuid) from public, anon;
grant execute on function public.is_group_owner(uuid) to authenticated;

-- Automatically add group creator as owner member
create or replace function public.handle_new_study_group()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  creator_name text;
begin
  select coalesce(nullif(trim(p.name), ''), 'Student Planner')
  into creator_name
  from public.profiles p
  where p.id = new.owner_id;

  insert into public.study_group_members (group_id, user_id, role, display_name)
  values (new.id, new.owner_id, 'owner', coalesce(creator_name, 'Student Planner'))
  on conflict (group_id, user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_study_group() from public, anon, authenticated;

drop trigger if exists trg_study_group_owner_member on public.study_groups;
create trigger trg_study_group_owner_member
  after insert on public.study_groups
  for each row execute procedure public.handle_new_study_group();

-- Controlled invite join RPC: only way a non-member can join via valid invite_code
create or replace function public.join_study_group_by_code(code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_id uuid := (select auth.uid());
  target_group_id uuid;
  caller_name text;
begin
  if caller_id is null then
    raise exception 'Authentication required.';
  end if;

  select g.id
  into target_group_id
  from public.study_groups g
  where upper(g.invite_code) = upper(trim(coalesce(code, '')))
  limit 1;

  if target_group_id is null then
    return null;
  end if;

  select coalesce(nullif(trim(p.name), ''), 'Student Planner')
  into caller_name
  from public.profiles p
  where p.id = caller_id;

  insert into public.study_group_members (group_id, user_id, role, display_name)
  values (target_group_id, caller_id, 'member', coalesce(caller_name, 'Student Planner'))
  on conflict (group_id, user_id) do nothing;

  return target_group_id;
end;
$$;

revoke all on function public.join_study_group_by_code(text) from public, anon;
grant execute on function public.join_study_group_by_code(text) to authenticated;

-- Enable & force RLS
alter table public.study_groups enable row level security;
alter table public.study_groups force row level security;
alter table public.study_group_members enable row level security;
alter table public.study_group_members force row level security;

-- study_groups policies
drop policy if exists "study_groups_member_select" on public.study_groups;
drop policy if exists "study_groups_owner_insert" on public.study_groups;
drop policy if exists "study_groups_owner_update" on public.study_groups;
drop policy if exists "study_groups_owner_delete" on public.study_groups;

create policy "study_groups_member_select"
  on public.study_groups for select to authenticated
  using (public.is_group_member(id) or owner_id = (select auth.uid()));

create policy "study_groups_owner_insert"
  on public.study_groups for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy "study_groups_owner_update"
  on public.study_groups for update to authenticated
  using (public.is_group_owner(id))
  with check (public.is_group_owner(id));

create policy "study_groups_owner_delete"
  on public.study_groups for delete to authenticated
  using (owner_id = (select auth.uid()));

-- study_group_members policies
drop policy if exists "study_group_members_select" on public.study_group_members;
drop policy if exists "study_group_members_self_update" on public.study_group_members;
drop policy if exists "study_group_members_delete" on public.study_group_members;

create policy "study_group_members_select"
  on public.study_group_members for select to authenticated
  using (public.is_group_member(group_id));

create policy "study_group_members_self_update"
  on public.study_group_members for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and public.is_group_member(group_id)
  );

create or replace function public.prevent_member_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role <> old.role and not public.is_group_owner(old.group_id) then
    raise exception 'Only group owners may change roles.';
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_member_role_escalation() from public, anon, authenticated;

drop trigger if exists trg_prevent_member_role_escalation on public.study_group_members;
create trigger trg_prevent_member_role_escalation
  before update on public.study_group_members
  for each row execute procedure public.prevent_member_role_escalation();

create policy "study_group_members_delete"
  on public.study_group_members for delete to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_group_owner(group_id)
  );

-- updated_at trigger
drop trigger if exists trg_study_groups_updated_at on public.study_groups;
create trigger trg_study_groups_updated_at
  before update on public.study_groups
  for each row execute procedure public.set_updated_at();

-- Realtime publication
do $$
declare
  tbl text;
begin
  foreach tbl in array array['study_groups', 'study_group_members']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I;', tbl);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;
