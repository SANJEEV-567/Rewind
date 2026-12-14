-- Migration 0013: Personal Syllabus (Subjects -> Units -> Topics) with Strict Per-User RLS & Realtime

create table if not exists public.syllabus_subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 140),
  exam_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_syllabus_subjects_user_created
  on public.syllabus_subjects (user_id, created_at);

create table if not exists public.syllabus_units (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.syllabus_subjects(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 140),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_syllabus_units_user_subject_pos
  on public.syllabus_units (user_id, subject_id, position);

create index if not exists idx_syllabus_units_subject_id
  on public.syllabus_units (subject_id);

create table if not exists public.syllabus_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.syllabus_subjects(id) on delete cascade,
  unit_id uuid not null references public.syllabus_units(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  status text not null default 'not_started' check (status in ('not_started', 'learning', 'done', 'revise')),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_syllabus_topics_user_unit_pos
  on public.syllabus_topics (user_id, unit_id, position);

create index if not exists idx_syllabus_topics_subject_id
  on public.syllabus_topics (subject_id);

create index if not exists idx_syllabus_topics_unit_id
  on public.syllabus_topics (unit_id);

-- Enable & Force RLS
alter table public.syllabus_subjects enable row level security;
alter table public.syllabus_subjects force row level security;
alter table public.syllabus_units enable row level security;
alter table public.syllabus_units force row level security;
alter table public.syllabus_topics enable row level security;
alter table public.syllabus_topics force row level security;

-- Policies: syllabus_subjects
drop policy if exists "syllabus_subjects_own_select" on public.syllabus_subjects;
drop policy if exists "syllabus_subjects_own_insert" on public.syllabus_subjects;
drop policy if exists "syllabus_subjects_own_update" on public.syllabus_subjects;
drop policy if exists "syllabus_subjects_own_delete" on public.syllabus_subjects;

create policy "syllabus_subjects_own_select"
  on public.syllabus_subjects for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "syllabus_subjects_own_insert"
  on public.syllabus_subjects for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "syllabus_subjects_own_update"
  on public.syllabus_subjects for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "syllabus_subjects_own_delete"
  on public.syllabus_subjects for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Policies: syllabus_units
drop policy if exists "syllabus_units_own_select" on public.syllabus_units;
drop policy if exists "syllabus_units_own_insert" on public.syllabus_units;
drop policy if exists "syllabus_units_own_update" on public.syllabus_units;
drop policy if exists "syllabus_units_own_delete" on public.syllabus_units;

create policy "syllabus_units_own_select"
  on public.syllabus_units for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "syllabus_units_own_insert"
  on public.syllabus_units for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.syllabus_subjects s
      where s.id = subject_id and s.user_id = (select auth.uid())
    )
  );

create policy "syllabus_units_own_update"
  on public.syllabus_units for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.syllabus_subjects s
      where s.id = subject_id and s.user_id = (select auth.uid())
    )
  );

create policy "syllabus_units_own_delete"
  on public.syllabus_units for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Policies: syllabus_topics
drop policy if exists "syllabus_topics_own_select" on public.syllabus_topics;
drop policy if exists "syllabus_topics_own_insert" on public.syllabus_topics;
drop policy if exists "syllabus_topics_own_update" on public.syllabus_topics;
drop policy if exists "syllabus_topics_own_delete" on public.syllabus_topics;

create policy "syllabus_topics_own_select"
  on public.syllabus_topics for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "syllabus_topics_own_insert"
  on public.syllabus_topics for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.syllabus_subjects s
      where s.id = subject_id and s.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.syllabus_units u
      where u.id = unit_id and u.subject_id = subject_id and u.user_id = (select auth.uid())
    )
  );

create policy "syllabus_topics_own_update"
  on public.syllabus_topics for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.syllabus_subjects s
      where s.id = subject_id and s.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.syllabus_units u
      where u.id = unit_id and u.subject_id = subject_id and u.user_id = (select auth.uid())
    )
  );

create policy "syllabus_topics_own_delete"
  on public.syllabus_topics for delete to authenticated
  using ((select auth.uid()) = user_id);

-- updated_at triggers
do $$
declare
  tbl text;
begin
  foreach tbl in array array['syllabus_subjects', 'syllabus_units', 'syllabus_topics']
  loop
    execute format('drop trigger if exists trg_%I_updated_at on public.%I;', tbl, tbl);
    execute format(
      'create trigger trg_%I_updated_at before update on public.%I for each row execute procedure public.set_updated_at();',
      tbl, tbl
    );
  end loop;
end $$;

-- Realtime publication
do $$
declare
  tbl text;
begin
  foreach tbl in array array['syllabus_subjects', 'syllabus_units', 'syllabus_topics']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I;', tbl);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;
