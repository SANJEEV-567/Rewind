-- Migration 0013: Habit Schedule Columns (already applied on Supabase project fkzdfbutscoolodaxihn)
alter table public.habits
  add column if not exists time_of_day text not null default 'anytime' check (time_of_day in ('anytime', 'morning', 'afternoon', 'evening')),
  add column if not exists reminder_time text,
  add column if not exists days_of_week smallint[] not null default '{0,1,2,3,4,5,6}'::smallint[] check (days_of_week <@ array[0,1,2,3,4,5,6]::smallint[]);
