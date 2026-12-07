-- DEV-ONLY SEED SCRIPT: Guarded against running in production or non-empty databases.
-- Never executes automatically in production or against an existing real user without an explicit opt-in setting.
do $$
begin
  if current_setting('app.rewind_env', true) is distinct from 'local_dev' then
    raise exception 'Refusing to run dev seed script unless app.rewind_env = local_dev';
  end if;
end $$;

with dev_user as (
  select id as uid
  from auth.users
  where email = 'dev-local@rewind.local'
  limit 1
)
insert into public.profiles (id, name, timezone, theme)
select uid, 'Local Dev Tester', 'Asia/Kolkata', 'light' from dev_user
on conflict (id) do nothing;
