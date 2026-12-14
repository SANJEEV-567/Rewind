-- Migration 0018: Owner-only shared syllabus writes & "I can help" topic helpers

-- 1. Restrict shared syllabus mutations (INSERT/UPDATE/DELETE) to group owners; all members still view via SELECT
drop policy if exists "group_subjects_member_insert" on public.group_syllabus_subjects;
drop policy if exists "group_subjects_member_delete" on public.group_syllabus_subjects;
create policy "group_subjects_owner_insert"
  on public.group_syllabus_subjects for insert to authenticated
  with check (public.is_group_owner(group_id) and created_by = (select auth.uid()));
create policy "group_subjects_owner_update"
  on public.group_syllabus_subjects for update to authenticated
  using (public.is_group_owner(group_id))
  with check (public.is_group_owner(group_id));
create policy "group_subjects_owner_delete"
  on public.group_syllabus_subjects for delete to authenticated
  using (public.is_group_owner(group_id));

drop policy if exists "group_units_member_insert" on public.group_syllabus_units;
drop policy if exists "group_units_member_delete" on public.group_syllabus_units;
create policy "group_units_owner_insert"
  on public.group_syllabus_units for insert to authenticated
  with check (
    public.is_group_owner(group_id)
    and created_by = (select auth.uid())
    and exists (
      select 1 from public.group_syllabus_subjects s
      where s.id = subject_id and s.group_id = group_id
    )
  );
create policy "group_units_owner_update"
  on public.group_syllabus_units for update to authenticated
  using (public.is_group_owner(group_id))
  with check (public.is_group_owner(group_id));
create policy "group_units_owner_delete"
  on public.group_syllabus_units for delete to authenticated
  using (public.is_group_owner(group_id));

drop policy if exists "group_topics_member_insert" on public.group_syllabus_topics;
drop policy if exists "group_topics_member_delete" on public.group_syllabus_topics;
create policy "group_topics_owner_insert"
  on public.group_syllabus_topics for insert to authenticated
  with check (
    public.is_group_owner(group_id)
    and created_by = (select auth.uid())
    and exists (
      select 1 from public.group_syllabus_units u
      where u.id = unit_id and u.subject_id = subject_id and u.group_id = group_id
    )
  );
create policy "group_topics_owner_update"
  on public.group_syllabus_topics for update to authenticated
  using (public.is_group_owner(group_id))
  with check (public.is_group_owner(group_id));
create policy "group_topics_owner_delete"
  on public.group_syllabus_topics for delete to authenticated
  using (public.is_group_owner(group_id));

-- 2. Peer teaching volunteers ("I can help") per shared syllabus topic
create table if not exists public.group_topic_helpers (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  topic_id uuid not null references public.group_syllabus_topics(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  helper_name text not null default 'Member',
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (topic_id, user_id)
);

create index if not exists idx_group_topic_helpers_group_topic
  on public.group_topic_helpers (group_id, topic_id);

alter table public.group_topic_helpers enable row level security;
alter table public.group_topic_helpers force row level security;

drop policy if exists "group_helpers_member_select" on public.group_topic_helpers;
drop policy if exists "group_helpers_self_insert" on public.group_topic_helpers;
drop policy if exists "group_helpers_self_delete" on public.group_topic_helpers;

create policy "group_helpers_member_select"
  on public.group_topic_helpers for select to authenticated
  using (public.is_group_member(group_id));

create policy "group_helpers_self_insert"
  on public.group_topic_helpers for insert to authenticated
  with check (
    public.is_group_member(group_id)
    and user_id = (select auth.uid())
    and exists (
      select 1 from public.group_syllabus_topics t
      where t.id = topic_id and t.group_id = group_id
    )
  );

create policy "group_helpers_self_delete"
  on public.group_topic_helpers for delete to authenticated
  using (public.is_group_member(group_id) and user_id = (select auth.uid()));

do $$
begin
  begin
    alter publication supabase_realtime add table public.group_topic_helpers;
  exception when duplicate_object then
    null;
  end;
end $$;
