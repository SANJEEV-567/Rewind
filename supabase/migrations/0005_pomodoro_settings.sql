-- Migration 0005: Additive, backward-compatible Pomodoro timer preferences on public.profiles
alter table public.profiles
  add column if not exists pomodoro_focus_min integer not null default 25 check (pomodoro_focus_min between 5 and 120),
  add column if not exists pomodoro_short_break_min integer not null default 5 check (pomodoro_short_break_min between 1 and 30),
  add column if not exists pomodoro_long_break_min integer not null default 15 check (pomodoro_long_break_min between 5 and 60),
  add column if not exists pomodoro_sessions_before_long integer not null default 4 check (pomodoro_sessions_before_long between 2 and 8),
  add column if not exists pomodoro_auto_start_breaks boolean not null default false,
  add column if not exists pomodoro_auto_start_next boolean not null default false,
  add column if not exists pomodoro_sound_enabled boolean not null default true,
  add column if not exists pomodoro_sound_volume integer not null default 70 check (pomodoro_sound_volume between 0 and 100);
