-- Migration 0006: Complete cloud schema for profiles, goals, sleep_logs, tasks, reviews, and logs
alter table public.profiles
  add column if not exists daily_available_hours integer not null default 6 check (daily_available_hours between 1 and 16),
  add column if not exists quiet_hours_start text not null default '22:30',
  add column if not exists quiet_hours_end text not null default '07:00',
  add column if not exists top3_task_ids jsonb not null default '[]'::jsonb,
  add column if not exists last_carryover_date date,
  add column if not exists active_timer_session jsonb,
  add column if not exists updated_at timestamptz not null default now();

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 140),
  category text not null check (category in ('skills', 'projects', 'fitness', 'hobbies')),
  weekly_target_hours numeric(4,1) not null default 3 check (weekly_target_hours between 0.5 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sleep_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  bedtime text not null default '23:00',
  hours numeric(4,2) not null check (hours between 0 and 24),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

alter table public.tasks
  add column if not exists planned_start text,
  add column if not exists goal_id uuid references public.goals(id) on delete set null,
  add column if not exists category text check (category in ('assignment', 'study', 'project', 'health', 'errand', 'other'));

alter table public.time_logs
  add column if not exists distracted_count integer not null default 0 check (distracted_count >= 0),
  add column if not exists updated_at timestamptz not null default now();

alter table public.reviews
  add column if not exists energy smallint not null default 3 check (energy between 1 and 5),
  add column if not exists q2_watch_task_id uuid references public.tasks(id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();

alter table public.habits add column if not exists updated_at timestamptz not null default now();
alter table public.habit_logs add column if not exists updated_at timestamptz not null default now();
alter table public.weekly_reports add column if not exists updated_at timestamptz not null default now();
alter table public.push_subscriptions add column if not exists updated_at timestamptz not null default now();
alter table public.ai_usage add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_goals_user_created on public.goals (user_id, created_at desc);
create index if not exists idx_sleep_logs_user_date on public.sleep_logs (user_id, date desc);
create index if not exists idx_habits_user on public.habits (user_id);
create index if not exists idx_feedback_user_created on public.feedback (user_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
