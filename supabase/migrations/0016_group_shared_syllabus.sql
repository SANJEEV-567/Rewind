-- Migration 0015: Shared Group Syllabus & Per-Member Independent Progress

create table if not exists public.group_syllabus_subjects (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 140),
  exam_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_group_syllabus_subjects_group
  on public.group_syllabus_subjects (group_id, created_at);

create table if not exists public.group_syllabus_units (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  subject_id uuid not null references public.group_syllabus_subjects(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 140),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_group_syllabus_units_group_subject
  on public.group_syllabus_units (group_id, subject_id, position);

create table if not exists public.group_syllabus_topics (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  subject_id uuid not null references public.group_syllabus_subjects(id) on delete cascade,
  unit_id uuid not null references public.group_syllabus_units(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_group_syllabus_topics_group_unit
  on public.group_syllabus_topics (group_id, unit_id, position);

create table if not exists public.group_topic_progress (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  topic_id uuid not null references public.group_syllabus_topics(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'not_started' check (status in ('not_started', 'learning', 'done', 'revise')),
  updated_at timestamptz not null default now(),
  unique (topic_id, user_id)
);

create index if not exists idx_group_topic_progress_group_user
  on public.group_topic_progress (group_id, user_id);

-- Force RLS on all shared syllabus & progress tables
alter table public.group_syllabus_subjects enable row level security;
alter table public.group_syllabus_subjects force row level security;
alter table public.group_syllabus_units enable row level security;
alter table public.group_syllabus_units force row level security;
alter table public.group_syllabus_topics enable row level security;
alter table public.group_syllabus_topics force row level security;
alter table public.group_topic_progress enable row level security;
alter table public.group_topic_progress force row level security;

-- Shared Subjects policies
drop policy if exists "group_subjects_member_select" on public.group_syllabus_subjects;
drop policy if exists "group_subjects_member_insert" on public.group_syllabus_subjects;
drop policy if exists "group_subjects_member_delete" on public.group_syllabus_subjects;

create policy "group_subjects_member_select"
  on public.group_syllabus_subjects for select to authenticated
  using (public.is_group_member(group_id));

create policy "group_subjects_member_insert"
  on public.group_syllabus_subjects for insert to authenticated
  with check (public.is_group_member(group_id) and created_by = (select auth.uid()));

create policy "group_subjects_member_delete"
  on public.group_syllabus_subjects for delete to authenticated
  using (
    public.is_group_member(group_id)
    and (created_by = (select auth.uid()) or public.is_group_owner(group_id))
  );

-- Shared Units policies
drop policy if exists "group_units_member_select" on public.group_syllabus_units;
drop policy if exists "group_units_member_insert" on public.group_syllabus_units;
drop policy if exists "group_units_member_delete" on public.group_syllabus_units;

create policy "group_units_member_select"
  on public.group_syllabus_units for select to authenticated
  using (public.is_group_member(group_id));

create policy "group_units_member_insert"
  on public.group_syllabus_units for insert to authenticated
  with check (
    public.is_group_member(group_id)
    and created_by = (select auth.uid())
    and exists (
      select 1 from public.group_syllabus_subjects s
      where s.id = subject_id and s.group_id = group_id
    )
  );

create policy "group_units_member_delete"
  on public.group_syllabus_units for delete to authenticated
  using (
    public.is_group_member(group_id)
    and (created_by = (select auth.uid()) or public.is_group_owner(group_id))
  );

-- Shared Topics policies
drop policy if exists "group_topics_member_select" on public.group_syllabus_topics;
drop policy if exists "group_topics_member_insert" on public.group_syllabus_topics;
drop policy if exists "group_topics_member_delete" on public.group_syllabus_topics;

create policy "group_topics_member_select"
  on public.group_syllabus_topics for select to authenticated
  using (public.is_group_member(group_id));

create policy "group_topics_member_insert"
  on public.group_syllabus_topics for insert to authenticated
  with check (
    public.is_group_member(group_id)
    and created_by = (select auth.uid())
    and exists (
      select 1 from public.group_syllabus_units u
      where u.id = unit_id and u.subject_id = subject_id and u.group_id = group_id
    )
  );

create policy "group_topics_member_delete"
  on public.group_syllabus_topics for delete to authenticated
  using (
    public.is_group_member(group_id)
    and (created_by = (select auth.uid()) or public.is_group_owner(group_id))
  );

-- Per-Member Progress policies: all members read, each member writes ONLY own rows
drop policy if exists "group_progress_member_select" on public.group_topic_progress;
drop policy if exists "group_progress_self_insert" on public.group_topic_progress;
drop policy if exists "group_progress_self_update" on public.group_topic_progress;
drop policy if exists "group_progress_self_delete" on public.group_topic_progress;

create policy "group_progress_member_select"
  on public.group_topic_progress for select to authenticated
  using (public.is_group_member(group_id));

create policy "group_progress_self_insert"
  on public.group_topic_progress for insert to authenticated
  with check (
    public.is_group_member(group_id)
    and user_id = (select auth.uid())
    and exists (
      select 1 from public.group_syllabus_topics t
      where t.id = topic_id and t.group_id = group_id
    )
  );

create policy "group_progress_self_update"
  on public.group_topic_progress for update to authenticated
  using (public.is_group_member(group_id) and user_id = (select auth.uid()))
  with check (
    public.is_group_member(group_id)
    and user_id = (select auth.uid())
    and exists (
      select 1 from public.group_syllabus_topics t
      where t.id = topic_id and t.group_id = group_id
    )
  );

create policy "group_progress_self_delete"
  on public.group_topic_progress for delete to authenticated
  using (user_id = (select auth.uid()));

-- updated_at triggers
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'group_syllabus_subjects', 'group_syllabus_units', 'group_syllabus_topics', 'group_topic_progress'
  ]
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
  foreach tbl in array array[
    'group_syllabus_subjects', 'group_syllabus_units', 'group_syllabus_topics', 'group_topic_progress'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I;', tbl);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;
