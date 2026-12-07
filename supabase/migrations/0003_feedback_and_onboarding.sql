-- Migration 0003: Onboarding Preferences, Analytics Consent & In-App Feedback

alter table public.profiles
  add column if not exists analytics_consent boolean not null default false,
  add column if not exists onboarding_completed boolean not null default false,
  add column if not exists primary_goal text not null default 'study' check (primary_goal in ('study', 'fitness', 'work', 'mix')),
  add column if not exists review_reminder_time text not null default '21:30';

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in ('bug', 'feedback', 'feature')),
  message text not null check (char_length(message) between 5 and 1500),
  page text not null default '/today',
  viewport text not null default 'unknown',
  created_at timestamptz not null default now()
);

create index if not exists idx_feedback_created_at on public.feedback (created_at desc);

alter table public.feedback enable row level security;

create policy "feedback_select_own" on public.feedback
  for select using (auth.uid() = user_id);
create policy "feedback_insert_own" on public.feedback
  for insert with check (auth.uid() = user_id);
