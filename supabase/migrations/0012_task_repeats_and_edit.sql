-- Migration 0012: Repeating Tasks (task_repeats), Task Edit Metadata, Skipped Status & Idempotent Generation
-- Purely additive and backward-compatible with older frontend releases.

create table if not exists public.task_repeats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  notes text not null default '',
  urgent boolean not null default false,
  important boolean not null default true,
  estimate_min integer not null default 25 check (estimate_min between 5 and 480),
  time_of_day time,
  frequency text not null check (frequency in ('daily', 'weekdays', 'custom')),
  days_of_week smallint[] not null default '{}'::smallint[] check (days_of_week <@ array[0,1,2,3,4,5,6]::smallint[]),
  start_date date not null default current_date,
  end_date date,
  paused boolean not null default false,
  timezone text not null default 'Asia/Kolkata',
  goal_id uuid references public.goals(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);

create index if not exists idx_task_repeats_user_paused
  on public.task_repeats (user_id, paused);

create index if not exists idx_task_repeats_goal_id
  on public.task_repeats (goal_id) where goal_id is not null;

-- Additive columns on public.tasks
alter table public.tasks
  add column if not exists repeat_id uuid references public.task_repeats(id) on delete set null,
  add column if not exists occurrence_date date;

create index if not exists idx_tasks_repeat_id
  on public.tasks (repeat_id) where repeat_id is not null;

create index if not exists idx_tasks_user_occ_date
  on public.tasks (user_id, occurrence_date) where occurrence_date is not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.tasks'::regclass
      and conname = 'tasks_repeat_occurrence_unique'
  ) then
    alter table public.tasks
      add constraint tasks_repeat_occurrence_unique unique (repeat_id, occurrence_date);
  end if;
end $$;

-- Extend tasks.status check constraint additively to include 'skipped'
do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.tasks'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.tasks drop constraint if exists %I;', c.conname);
  end loop;

  alter table public.tasks
    add constraint tasks_status_check
    check (status in ('todo', 'done', 'carried', 'skipped', 'deleted'));
end $$;

-- Enable and force RLS on public.task_repeats
alter table public.task_repeats enable row level security;
alter table public.task_repeats force row level security;

drop policy if exists "task_repeats_own_select" on public.task_repeats;
drop policy if exists "task_repeats_own_insert" on public.task_repeats;
drop policy if exists "task_repeats_own_update" on public.task_repeats;
drop policy if exists "task_repeats_own_delete" on public.task_repeats;

create policy "task_repeats_own_select"
  on public.task_repeats for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "task_repeats_own_insert"
  on public.task_repeats for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid())))
  );

create policy "task_repeats_own_update"
  on public.task_repeats for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid())))
  );

create policy "task_repeats_own_delete"
  on public.task_repeats for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Harden tasks policies so a user can never attach another user's repeat_id
drop policy if exists "tasks_own_insert" on public.tasks;
drop policy if exists "tasks_own_update" on public.tasks;

create policy "tasks_own_insert"
  on public.tasks for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid())))
    and (repeat_id is null or exists (select 1 from public.task_repeats r where r.id = repeat_id and r.user_id = (select auth.uid())))
  );

create policy "tasks_own_update"
  on public.tasks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid())))
    and (repeat_id is null or exists (select 1 from public.task_repeats r where r.id = repeat_id and r.user_id = (select auth.uid())))
  );

-- updated_at trigger on task_repeats
drop trigger if exists trg_task_repeats_updated_at on public.task_repeats;
create trigger trg_task_repeats_updated_at
  before update on public.task_repeats
  for each row execute procedure public.set_updated_at();

-- Add task_repeats to Supabase Realtime publication
do $$
begin
  begin
    alter publication supabase_realtime add table public.task_repeats;
  exception when duplicate_object then
    null;
  end;
end $$;

-- Update midnight cron RPC:
-- 1) Close yesterday's unfinished repeating instances quietly as 'skipped' (never carry over or pile up)
-- 2) Carry over only non-repeating (repeat_id is null) unfinished past-due tasks
-- 3) Auto-urgency for <= 48h active tasks
-- 4) Idempotently generate today's instances per user timezone (no past backlog)
create or replace function public.run_midnight_carryover()
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  -- 1. Close unfinished repeating instances from previous local days as 'skipped'
  update public.tasks t
  set status = 'skipped'
  from public.profiles p
  where t.user_id = p.id
    and t.repeat_id is not null
    and t.status in ('todo', 'carried')
    and coalesce(
      t.occurrence_date,
      case when t.due_at is not null then (t.due_at at time zone coalesce(p.timezone, 'UTC'))::date else null end
    ) < (now() at time zone coalesce(p.timezone, 'UTC'))::date;

  -- 2. Carry over non-repeating unfinished tasks cleanly
  update public.tasks t
  set
    status = 'carried',
    carried_count = t.carried_count + 1,
    due_at = (
      (date_trunc('day', now() at time zone coalesce(p.timezone, 'UTC')) + interval '18 hours')
      at time zone coalesce(p.timezone, 'UTC')
    )
  from public.profiles p
  where t.user_id = p.id
    and t.repeat_id is null
    and t.status in ('todo', 'carried')
    and t.due_at is not null
    and (t.due_at at time zone coalesce(p.timezone, 'UTC'))
        < date_trunc('day', now() at time zone coalesce(p.timezone, 'UTC'));

  -- 3. Auto-urgency for tasks due within 48h
  update public.tasks
  set urgent = true
  where status in ('todo', 'carried')
    and urgent = false
    and due_at is not null
    and due_at <= now() + interval '48 hours';

  -- 4. Idempotent instance generation for today (per rule/profile timezone)
  insert into public.tasks (
    user_id,
    title,
    notes,
    urgent,
    important,
    due_at,
    estimate_min,
    status,
    goal_id,
    repeat_id,
    occurrence_date
  )
  select
    r.user_id,
    r.title,
    r.notes,
    (
      r.urgent
      or (
        ((now() at time zone coalesce(r.timezone, p.timezone, 'UTC'))::date + coalesce(r.time_of_day, time '18:00'))
        at time zone coalesce(r.timezone, p.timezone, 'UTC')
      ) <= now() + interval '48 hours'
    ),
    r.important,
    (
      ((now() at time zone coalesce(r.timezone, p.timezone, 'UTC'))::date + coalesce(r.time_of_day, time '18:00'))
      at time zone coalesce(r.timezone, p.timezone, 'UTC')
    ),
    r.estimate_min,
    'todo',
    r.goal_id,
    r.id,
    (now() at time zone coalesce(r.timezone, p.timezone, 'UTC'))::date
  from public.task_repeats r
  join public.profiles p on p.id = r.user_id
  where r.paused = false
    and r.start_date <= (now() at time zone coalesce(r.timezone, p.timezone, 'UTC'))::date
    and (r.end_date is null or r.end_date >= (now() at time zone coalesce(r.timezone, p.timezone, 'UTC'))::date)
    and (
      r.frequency = 'daily'
      or (
        r.frequency = 'weekdays'
        and extract(dow from (now() at time zone coalesce(r.timezone, p.timezone, 'UTC'))::date)::int between 1 and 5
      )
      or (
        r.frequency = 'custom'
        and extract(dow from (now() at time zone coalesce(r.timezone, p.timezone, 'UTC'))::date)::smallint = any(r.days_of_week)
      )
    )
  on conflict (repeat_id, occurrence_date) do nothing;
end;
$$;

revoke all on function public.run_midnight_carryover() from public, anon, authenticated;
grant execute on function public.run_midnight_carryover() to service_role;
