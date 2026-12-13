-- Rollback for 0012_task_repeats_and_edit.sql
-- Safely reverses additive objects without deleting existing task rows (repeat_id becomes null).

-- Restore tasks policies to prior goal-only check
drop policy if exists "tasks_own_insert" on public.tasks;
drop policy if exists "tasks_own_update" on public.tasks;

create policy "tasks_own_insert"
  on public.tasks for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid())))
  );

create policy "tasks_own_update"
  on public.tasks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid())))
  );

-- Restore run_midnight_carryover() to 0010 version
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

-- Drop tasks repeat columns and constraints
alter table public.tasks drop constraint if exists tasks_repeat_occurrence_unique;
drop index if exists public.idx_tasks_repeat_id;
drop index if exists public.idx_tasks_user_occ_date;

alter table public.tasks
  drop column if exists occurrence_date,
  drop column if exists repeat_id;

-- Convert any 'skipped' status back to 'deleted' before narrowing status check
update public.tasks set status = 'deleted' where status = 'skipped';
alter table public.tasks drop constraint if exists tasks_status_check;
alter table public.tasks add constraint tasks_status_check check (status in ('todo', 'done', 'carried', 'deleted'));

-- Remove task_repeats from realtime & drop table
do $$
begin
  alter publication supabase_realtime drop table public.task_repeats;
exception when undefined_object then
  null;
end $$;

drop table if exists public.task_repeats cascade;
