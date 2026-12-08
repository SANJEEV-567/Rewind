-- Dev-Only Seed Data for Local Testing
-- Safety guard: prevents accidental execution against staging or production databases.
do $$
begin
  if coalesce(current_setting('app.rewind_env', true), '') <> 'dev' then
    raise exception 'supabase/seed.sql is dev-only. Run: SET app.rewind_env = ''dev''; before executing.';
  end if;
end $$;

with dev_user as (
  select coalesce(
    (select id from auth.users limit 1),
    '00000000-0000-0000-0000-000000000001'::uuid
  ) as uid
)
insert into public.profiles (id, name, timezone, theme)
select uid, 'Local Dev User', 'Asia/Kolkata', 'light' from dev_user
on conflict (id) do nothing;

insert into public.tasks (user_id, title, notes, urgent, important, due_at, estimate_min, status, carried_count)
select uid, t.title, t.notes, t.urgent, t.important, t.due_at, t.estimate_min, t.status, t.carried_count
from dev_user,
(values
  ('Submit DBMS assignment', 'Normalize ER diagram to 3NF and export PDF.', true, true, now() + interval '6 hours', 60, 'todo', 0),
  ('Prepare OS Lab viva questions', 'Revise CPU scheduling and deadlock avoidance.', true, true, now() + interval '20 hours', 45, 'carried', 1),
  ('Draft summer internship resume', 'Quantify backend API project metrics.', false, true, now() + interval '5 days', 50, 'todo', 0),
  ('Outline System Design seminar slides', 'Create architecture diagram before Friday.', false, true, now() + interval '4 days', 40, 'todo', 0),
  ('Reply to club event logistics email', 'Confirm auditorium projector booking.', true, false, now() + interval '10 hours', 15, 'todo', 0),
  ('Clean up desktop screenshots', 'Archive old lecture captures.', false, false, now() + interval '7 days', 10, 'todo', 0)
) as t(title, notes, urgent, important, due_at, estimate_min, status, carried_count);

insert into public.habits (user_id, name, target_per_day)
select uid, h.name, h.target
from dev_user,
(values
  ('Drink 2.5L water', 3),
  ('Read 15 pages', 1),
  ('Deep work block (45m)', 1),
  ('Evening stretch (10m)', 1)
) as h(name, target);
