-- Realistic Student & Young Professional Seed Data
-- Replace :demo_user_id with an existing auth.users UUID when running in Supabase SQL Editor.

with demo_user as (
  select coalesce(
    (select id from auth.users limit 1),
    '00000000-0000-0000-0000-000000000001'::uuid
  ) as uid
)
insert into public.profiles (id, name, timezone, theme)
select uid, 'Aarav Mehta', 'Asia/Kolkata', 'light' from demo_user
on conflict (id) do nothing;

insert into public.tasks (user_id, title, notes, urgent, important, due_at, estimate_min, status, carried_count)
select uid, t.title, t.notes, t.urgent, t.important, t.due_at, t.estimate_min, t.status, t.carried_count
from demo_user,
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
from demo_user,
(values
  ('Drink 2.5L water', 3),
  ('Read 15 pages', 1),
  ('Deep work block (45m)', 1),
  ('Evening stretch (10m)', 1)
) as h(name, target);
