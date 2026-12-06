-- REWIND Initial Schema, Indexes, RLS Policies & Midnight Carry-Over Function

create extension if not exists "pgcrypto";

-- 1. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'Student Planner',
  timezone text not null default 'Asia/Kolkata',
  theme text not null default 'light' check (theme in ('light', 'dark')),
  created_at timestamptz not null default now()
);

-- 2. Tasks (Eisenhower Matrix)
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 240),
  notes text not null default '',
  urgent boolean not null default false,
  important boolean not null default true,
  quadrant text not null generated always as (
    case
      when urgent and important then 'Q1'
      when not urgent and important then 'Q2'
      when urgent and not important then 'Q3'
      else 'Q4'
    end
  ) stored,
  due_at timestamptz,
  estimate_min integer not null default 25 check (estimate_min between 5 and 480),
  status text not null default 'todo' check (status in ('todo', 'done', 'carried', 'deleted')),
  carried_count integer not null default 0 check (carried_count >= 0),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

-- 3. Habits
create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 140),
  target_per_day integer not null default 1 check (target_per_day between 1 and 20),
  created_at timestamptz not null default now()
);

-- 4. Habit Logs
create table if not exists public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.habits(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  value integer not null default 0 check (value >= 0),
  unique (habit_id, date)
);

-- 5. Time Logs (Pomodoro / Focus Timer)
create table if not exists public.time_logs (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  check (ended_at >= started_at)
);

-- 6. Night Reviews (30-second reflection)
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  mood smallint not null check (mood between 1 and 5),
  went_well text not null default '',
  didnt text not null default '',
  fix text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

-- 7. Weekly Reports
create table if not exists public.weekly_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  week_start date not null,
  quadrant_pct jsonb not null default '{"Q1":0,"Q2":0,"Q3":0,"Q4":0}'::jsonb,
  completion_rate numeric(5,2) not null default 0,
  insight_text text not null default '',
  unique (user_id, week_start)
);

-- Performance Indexes
create index if not exists idx_tasks_user_due on public.tasks (user_id, due_at);
create index if not exists idx_tasks_user_quadrant_status on public.tasks (user_id, quadrant, status);
create index if not exists idx_habit_logs_user_date on public.habit_logs (user_id, date);
create index if not exists idx_time_logs_user_started on public.time_logs (user_id, started_at);
create index if not exists idx_reviews_user_date on public.reviews (user_id, date);
create index if not exists idx_weekly_reports_user_week on public.weekly_reports (user_id, week_start);

-- Enable Row Level Security on every table
alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.time_logs enable row level security;
alter table public.reviews enable row level security;
alter table public.weekly_reports enable row level security;

-- RLS Policies: users can only read/write their own rows
create policy "profiles_own_select" on public.profiles
  for select using (auth.uid() = id);
create policy "profiles_own_insert" on public.profiles
  for insert with check (auth.uid() = id);
create policy "profiles_own_update" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "profiles_own_delete" on public.profiles
  for delete using (auth.uid() = id);

create policy "tasks_own_all" on public.tasks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "habits_own_all" on public.habits
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "habit_logs_own_all" on public.habit_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "time_logs_own_all" on public.time_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "reviews_own_all" on public.reviews
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "weekly_reports_own_all" on public.weekly_reports
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Auto-create profile when a new Supabase Auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Midnight carry-over + 48-hour auto-urgency job
create or replace function public.run_midnight_carryover()
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  update public.tasks
  set
    status = 'carried',
    carried_count = carried_count + 1,
    due_at = date_trunc('day', now()) + interval '18 hours'
  where status in ('todo', 'carried')
    and due_at is not null
    and due_at < date_trunc('day', now());

  update public.tasks
  set urgent = true
  where status in ('todo', 'carried')
    and urgent = false
    and due_at is not null
    and due_at <= now() + interval '48 hours';
end;
$$;
