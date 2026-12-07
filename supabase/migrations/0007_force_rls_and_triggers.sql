-- Migration 0007: Enable & FORCE RLS on all 12 public tables and revoke RPC execution on rls_auto_enable
alter table public.profiles enable row level security;
alter table public.profiles force row level security;
alter table public.tasks enable row level security;
alter table public.tasks force row level security;
alter table public.habits enable row level security;
alter table public.habits force row level security;
alter table public.habit_logs enable row level security;
alter table public.habit_logs force row level security;
alter table public.sleep_logs enable row level security;
alter table public.sleep_logs force row level security;
alter table public.goals enable row level security;
alter table public.goals force row level security;
alter table public.time_logs enable row level security;
alter table public.time_logs force row level security;
alter table public.reviews enable row level security;
alter table public.reviews force row level security;
alter table public.weekly_reports enable row level security;
alter table public.weekly_reports force row level security;
alter table public.push_subscriptions enable row level security;
alter table public.push_subscriptions force row level security;
alter table public.ai_usage enable row level security;
alter table public.ai_usage force row level security;
alter table public.feedback enable row level security;
alter table public.feedback force row level security;

revoke all on function public.rls_auto_enable() from public, anon, authenticated;
