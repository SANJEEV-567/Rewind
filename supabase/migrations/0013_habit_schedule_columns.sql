-- Migration 0013: Additive Habit Time-of-Day, Reminder & Weekday Schedule Columns
-- Purely additive and backward-compatible with older frontend/server releases.

alter table public.habits
  add column if not exists time_of_day text not null default 'anytime',
  add column if not exists reminder_time text,
  add column if not exists days_of_week smallint[] not null default '{0,1,2,3,4,5,6}'::smallint[];

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.habits'::regclass
      and conname = 'habits_time_of_day_check'
  ) then
    alter table public.habits
      add constraint habits_time_of_day_check
      check (time_of_day in ('anytime', 'morning', 'afternoon', 'evening'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.habits'::regclass
      and conname = 'habits_days_of_week_check'
  ) then
    alter table public.habits
      add constraint habits_days_of_week_check
      check (days_of_week <@ array[0,1,2,3,4,5,6]::smallint[]);
  end if;
end $$;
