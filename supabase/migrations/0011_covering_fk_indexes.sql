-- Migration 0011: Covering indexes for foreign keys
create index if not exists idx_tasks_goal_id on public.tasks (goal_id) where goal_id is not null;
create index if not exists idx_time_logs_task_id on public.time_logs (task_id);
create index if not exists idx_reviews_q2_watch_task_id on public.reviews (q2_watch_task_id) where q2_watch_task_id is not null;
