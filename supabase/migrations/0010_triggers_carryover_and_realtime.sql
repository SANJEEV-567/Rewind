-- Migration 0010: Updated-at triggers, timezone-aware midnight carry-over, and Realtime publication
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'profiles', 'tasks', 'habits', 'habit_logs', 'sleep_logs',
    'goals', 'time_logs', 'reviews', 'weekly_reports', 'push_subscriptions', 'ai_usage'
  ]
  loop
    execute format('drop trigger if exists trg_%I_updated_at on public.%I;', tbl, tbl);
    execute format(
      'create trigger trg_%I_updated_at before update on public.%I for each row execute procedure public.set_updated_at();',
      tbl, tbl
    );
  end loop;
end $$;

create or replace function public.run_midnight_carryover()
returns void
language plpgsql
security definer set search_path = public
as $$
begin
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
    and t.status in ('todo', 'carried')
    and t.due_at is not null
    and (t.due_at at time zone coalesce(p.timezone, 'UTC'))
        < date_trunc('day', now() at time zone coalesce(p.timezone, 'UTC'));

  update public.tasks
  set urgent = true
  where status in ('todo', 'carried')
    and urgent = false
    and due_at is not null
    and due_at <= now() + interval '48 hours';
end;
$$;

revoke all on function public.run_midnight_carryover() from public, anon, authenticated;
grant execute on function public.run_midnight_carryover() to service_role;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'profiles', 'tasks', 'habits', 'habit_logs', 'sleep_logs',
    'goals', 'time_logs', 'reviews', 'weekly_reports'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I;', tbl);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;
