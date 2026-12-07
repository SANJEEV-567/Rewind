-- Migration 0008: Strict TO authenticated policies with parent ownership checks (core tables)
drop policy if exists "profiles_own_select" on public.profiles;
drop policy if exists "profiles_own_insert" on public.profiles;
drop policy if exists "profiles_own_update" on public.profiles;
drop policy if exists "profiles_own_delete" on public.profiles;
create policy "profiles_own_select" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "profiles_own_insert" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles_own_update" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "profiles_own_delete" on public.profiles for delete to authenticated using ((select auth.uid()) = id);

drop policy if exists "goals_own_select" on public.goals;
drop policy if exists "goals_own_insert" on public.goals;
drop policy if exists "goals_own_update" on public.goals;
drop policy if exists "goals_own_delete" on public.goals;
create policy "goals_own_select" on public.goals for select to authenticated using ((select auth.uid()) = user_id);
create policy "goals_own_insert" on public.goals for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "goals_own_update" on public.goals for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "goals_own_delete" on public.goals for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "tasks_own_all" on public.tasks;
create policy "tasks_own_select" on public.tasks for select to authenticated using ((select auth.uid()) = user_id);
create policy "tasks_own_insert" on public.tasks for insert to authenticated with check ((select auth.uid()) = user_id and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid()))));
create policy "tasks_own_update" on public.tasks for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid()))));
create policy "tasks_own_delete" on public.tasks for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "habits_own_all" on public.habits;
create policy "habits_own_select" on public.habits for select to authenticated using ((select auth.uid()) = user_id);
create policy "habits_own_insert" on public.habits for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "habits_own_update" on public.habits for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "habits_own_delete" on public.habits for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "habit_logs_own_all" on public.habit_logs;
create policy "habit_logs_own_select" on public.habit_logs for select to authenticated using ((select auth.uid()) = user_id and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid())));
create policy "habit_logs_own_insert" on public.habit_logs for insert to authenticated with check ((select auth.uid()) = user_id and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid())));
create policy "habit_logs_own_update" on public.habit_logs for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = (select auth.uid())));
create policy "habit_logs_own_delete" on public.habit_logs for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "sleep_logs_own_select" on public.sleep_logs;
drop policy if exists "sleep_logs_own_insert" on public.sleep_logs;
drop policy if exists "sleep_logs_own_update" on public.sleep_logs;
drop policy if exists "sleep_logs_own_delete" on public.sleep_logs;
create policy "sleep_logs_own_select" on public.sleep_logs for select to authenticated using ((select auth.uid()) = user_id);
create policy "sleep_logs_own_insert" on public.sleep_logs for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "sleep_logs_own_update" on public.sleep_logs for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "sleep_logs_own_delete" on public.sleep_logs for delete to authenticated using ((select auth.uid()) = user_id);
