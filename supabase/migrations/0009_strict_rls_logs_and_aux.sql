-- Migration 0009: Strict TO authenticated policies with parent ownership checks (logs & aux tables)
drop policy if exists "time_logs_own_all" on public.time_logs;
create policy "time_logs_own_select" on public.time_logs for select to authenticated using ((select auth.uid()) = user_id and exists (select 1 from public.tasks t where t.id = task_id and t.user_id = (select auth.uid())));
create policy "time_logs_own_insert" on public.time_logs for insert to authenticated with check ((select auth.uid()) = user_id and exists (select 1 from public.tasks t where t.id = task_id and t.user_id = (select auth.uid())));
create policy "time_logs_own_update" on public.time_logs for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id and exists (select 1 from public.tasks t where t.id = task_id and t.user_id = (select auth.uid())));
create policy "time_logs_own_delete" on public.time_logs for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "reviews_own_all" on public.reviews;
create policy "reviews_own_select" on public.reviews for select to authenticated using ((select auth.uid()) = user_id);
create policy "reviews_own_insert" on public.reviews for insert to authenticated with check ((select auth.uid()) = user_id and (q2_watch_task_id is null or exists (select 1 from public.tasks t where t.id = q2_watch_task_id and t.user_id = (select auth.uid()))));
create policy "reviews_own_update" on public.reviews for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id and (q2_watch_task_id is null or exists (select 1 from public.tasks t where t.id = q2_watch_task_id and t.user_id = (select auth.uid()))));
create policy "reviews_own_delete" on public.reviews for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "weekly_reports_own_all" on public.weekly_reports;
create policy "weekly_reports_own_select" on public.weekly_reports for select to authenticated using ((select auth.uid()) = user_id);
create policy "weekly_reports_own_insert" on public.weekly_reports for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "weekly_reports_own_update" on public.weekly_reports for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "weekly_reports_own_delete" on public.weekly_reports for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own" on public.push_subscriptions for select to authenticated using ((select auth.uid()) = user_id);
create policy "push_subscriptions_insert_own" on public.push_subscriptions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "push_subscriptions_update_own" on public.push_subscriptions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "push_subscriptions_delete_own" on public.push_subscriptions for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "ai_usage_select_own" on public.ai_usage;
drop policy if exists "ai_usage_insert_own" on public.ai_usage;
drop policy if exists "ai_usage_update_own" on public.ai_usage;
drop policy if exists "ai_usage_delete_own" on public.ai_usage;
create policy "ai_usage_select_own" on public.ai_usage for select to authenticated using ((select auth.uid()) = user_id);
create policy "ai_usage_insert_own" on public.ai_usage for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "ai_usage_update_own" on public.ai_usage for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "ai_usage_delete_own" on public.ai_usage for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "feedback_select_own" on public.feedback;
drop policy if exists "feedback_insert_own" on public.feedback;
create policy "feedback_select_own" on public.feedback for select to authenticated using ((select auth.uid()) = user_id);
create policy "feedback_insert_own" on public.feedback for insert to authenticated with check ((select auth.uid()) = user_id);
