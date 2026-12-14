-- Migration 0016: Group Tasks, Notes/Links, Synced Focus Timer, "I'm Stuck" Help Threads & Activity Feed

create table if not exists public.group_tasks (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  author_name text not null default 'Student Planner',
  title text not null check (char_length(trim(title)) between 1 and 200),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_group_tasks_group_created
  on public.group_tasks (group_id, created_at desc);

create table if not exists public.group_notes (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  author_name text not null default 'Student Planner',
  title text not null check (char_length(trim(title)) between 1 and 160),
  body text not null default '' check (char_length(body) <= 2000),
  link_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_group_notes_group_created
  on public.group_notes (group_id, created_at desc);

create table if not exists public.group_timer_state (
  group_id uuid primary key references public.study_groups(id) on delete cascade,
  phase text not null default 'focus' check (phase in ('focus', 'shortBreak')),
  status text not null default 'idle' check (status in ('idle', 'running', 'paused')),
  duration_sec integer not null default 1500 check (duration_sec between 60 and 7200),
  remaining_sec integer not null default 1500 check (remaining_sec between 0 and 7200),
  end_at timestamptz,
  updated_by uuid references auth.users(id) on delete set null,
  updated_by_name text not null default 'Member',
  updated_at timestamptz not null default now()
);

create table if not exists public.group_topic_help (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  topic_id uuid not null references public.group_syllabus_topics(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  requester_name text not null default 'Member',
  note text not null default '' check (char_length(note) <= 500),
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_group_topic_help_group_topic
  on public.group_topic_help (group_id, topic_id, created_at desc);

create table if not exists public.group_topic_help_replies (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  help_id uuid not null references public.group_topic_help(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default 'Teammate',
  message text not null check (char_length(trim(message)) between 1 and 800),
  created_at timestamptz not null default now()
);

create index if not exists idx_group_help_replies_help
  on public.group_topic_help_replies (help_id, created_at asc);

create table if not exists public.group_activity (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  actor_name text not null default 'Member',
  kind text not null check (char_length(trim(kind)) between 1 and 40),
  summary text not null check (char_length(trim(summary)) between 1 and 240),
  created_at timestamptz not null default now()
);

create index if not exists idx_group_activity_group_created
  on public.group_activity (group_id, created_at desc);

-- Enable & force RLS
alter table public.group_tasks enable row level security;
alter table public.group_tasks force row level security;
alter table public.group_notes enable row level security;
alter table public.group_notes force row level security;
alter table public.group_timer_state enable row level security;
alter table public.group_timer_state force row level security;
alter table public.group_topic_help enable row level security;
alter table public.group_topic_help force row level security;
alter table public.group_topic_help_replies enable row level security;
alter table public.group_topic_help_replies force row level security;
alter table public.group_activity enable row level security;
alter table public.group_activity force row level security;

-- group_tasks policies (members collaborate on group tasks)
create policy "group_tasks_member_select"
  on public.group_tasks for select to authenticated
  using (public.is_group_member(group_id));
create policy "group_tasks_member_insert"
  on public.group_tasks for insert to authenticated
  with check (public.is_group_member(group_id) and created_by = (select auth.uid()));
create policy "group_tasks_member_update"
  on public.group_tasks for update to authenticated
  using (public.is_group_member(group_id))
  with check (public.is_group_member(group_id));
create policy "group_tasks_member_delete"
  on public.group_tasks for delete to authenticated
  using (
    public.is_group_member(group_id)
    and (created_by = (select auth.uid()) or public.is_group_owner(group_id))
  );

-- group_notes policies
create policy "group_notes_member_select"
  on public.group_notes for select to authenticated
  using (public.is_group_member(group_id));
create policy "group_notes_member_insert"
  on public.group_notes for insert to authenticated
  with check (public.is_group_member(group_id) and created_by = (select auth.uid()));
create policy "group_notes_member_delete"
  on public.group_notes for delete to authenticated
  using (
    public.is_group_member(group_id)
    and (created_by = (select auth.uid()) or public.is_group_owner(group_id))
  );

-- group_timer_state policies
create policy "group_timer_member_select"
  on public.group_timer_state for select to authenticated
  using (public.is_group_member(group_id));
create policy "group_timer_member_insert"
  on public.group_timer_state for insert to authenticated
  with check (public.is_group_member(group_id));
create policy "group_timer_member_update"
  on public.group_timer_state for update to authenticated
  using (public.is_group_member(group_id))
  with check (public.is_group_member(group_id));

-- group_topic_help policies
create policy "group_help_member_select"
  on public.group_topic_help for select to authenticated
  using (public.is_group_member(group_id));
create policy "group_help_member_insert"
  on public.group_topic_help for insert to authenticated
  with check (
    public.is_group_member(group_id)
    and user_id = (select auth.uid())
    and exists (
      select 1 from public.group_syllabus_topics t
      where t.id = topic_id and t.group_id = group_id
    )
  );
create policy "group_help_member_update"
  on public.group_topic_help for update to authenticated
  using (
    public.is_group_member(group_id)
    and (user_id = (select auth.uid()) or public.is_group_owner(group_id))
  )
  with check (public.is_group_member(group_id));

-- group_topic_help_replies policies
create policy "group_help_replies_member_select"
  on public.group_topic_help_replies for select to authenticated
  using (public.is_group_member(group_id));
create policy "group_help_replies_member_insert"
  on public.group_topic_help_replies for insert to authenticated
  with check (
    public.is_group_member(group_id)
    and user_id = (select auth.uid())
    and exists (
      select 1 from public.group_topic_help h
      where h.id = help_id and h.group_id = group_id
    )
  );

-- group_activity policies
create policy "group_activity_member_select"
  on public.group_activity for select to authenticated
  using (public.is_group_member(group_id));
create policy "group_activity_member_insert"
  on public.group_activity for insert to authenticated
  with check (public.is_group_member(group_id) and actor_id = (select auth.uid()));

-- updated_at triggers
do $$
declare
  tbl text;
begin
  foreach tbl in array array['group_tasks', 'group_notes', 'group_timer_state', 'group_topic_help']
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
    'group_tasks',
    'group_notes',
    'group_timer_state',
    'group_topic_help',
    'group_topic_help_replies',
    'group_activity'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I;', tbl);
    exception when duplicate_object then
      null;
    end;
  end loop;
end $$;
