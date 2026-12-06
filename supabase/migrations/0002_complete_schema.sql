-- Migration 0002: Complete REWIND Schema, Updated-At Triggers, Push Subscriptions, AI Usage & Granular RLS

-- Add updated_at to tasks and archived to habits
alter table public.tasks
  add column if not exists updated_at timestamptz not null default now();

alter table public.habits
  add column if not exists archived boolean not null default false;

-- Extend weekly_reports with best_day, worst_day, mood_trend, created_at
alter table public.weekly_reports
  add column if not exists best_day text not null default '',
  add column if not exists worst_day text not null default '',
  add column if not exists mood_trend jsonb not null default '[]'::jsonb,
  add column if not exists created_at timestamptz not null default now();

-- Push Subscriptions table
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null,
  keys jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

-- AI Usage table for server-side per-user daily rate limiting
create table if not exists public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  date date not null default current_date,
  calls integer not null default 0 check (calls >= 0),
  unique (user_id, date)
);

-- Requested indexes
create index if not exists idx_tasks_user_status_due on public.tasks (user_id, status, due_at);
create index if not exists idx_push_subscriptions_user on public.push_subscriptions (user_id);
create index if not exists idx_ai_usage_user_date on public.ai_usage (user_id, date);

-- Automatic updated_at trigger on tasks
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_tasks_updated_at on public.tasks;
create trigger trg_tasks_updated_at
  before update on public.tasks
  for each row execute procedure public.set_updated_at();

-- Enable RLS on new tables
alter table public.push_subscriptions enable row level security;
alter table public.ai_usage enable row level security;

-- Explicit SELECT / INSERT / UPDATE / DELETE policies on push_subscriptions & ai_usage
create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select using (auth.uid() = user_id);
create policy "push_subscriptions_insert_own" on public.push_subscriptions
  for insert with check (auth.uid() = user_id);
create policy "push_subscriptions_update_own" on public.push_subscriptions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete using (auth.uid() = user_id);

create policy "ai_usage_select_own" on public.ai_usage
  for select using (auth.uid() = user_id);
create policy "ai_usage_insert_own" on public.ai_usage
  for insert with check (auth.uid() = user_id);
create policy "ai_usage_update_own" on public.ai_usage
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "ai_usage_delete_own" on public.ai_usage
  for delete using (auth.uid() = user_id);
