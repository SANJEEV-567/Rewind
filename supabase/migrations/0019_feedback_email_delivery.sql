-- Migration 0019: Feedback email delivery tracking, 2000-char limit & persistent push_enabled setting
-- Reversible additive migration (does not drop or rename existing data).

alter table public.profiles
  add column if not exists push_enabled boolean not null default false;

alter table public.feedback
  alter column user_id drop not null;

alter table public.feedback
  drop constraint if exists feedback_message_check;

alter table public.feedback
  add constraint feedback_message_check check (char_length(message) between 5 and 2000);

alter table public.feedback
  add column if not exists app_version text,
  add column if not exists user_agent text,
  add column if not exists contact_email text,
  add column if not exists email_status text not null default 'pending',
  add column if not exists email_attempts integer not null default 0,
  add column if not exists last_email_error text,
  add column if not exists last_attempt_at timestamptz,
  add column if not exists next_retry_at timestamptz;

alter table public.feedback
  drop constraint if exists feedback_email_status_check;

alter table public.feedback
  add constraint feedback_email_status_check check (email_status in ('pending', 'sent', 'failed'));

alter table public.feedback
  drop constraint if exists feedback_email_attempts_check;

alter table public.feedback
  add constraint feedback_email_attempts_check check (email_attempts >= 0);

create index if not exists idx_feedback_retry
  on public.feedback (email_status, next_retry_at)
  where email_status in ('pending', 'failed');

-- Keep RLS strict: authenticated users insert/select only their own rows; server service role updates email_status.
notify pgrst, 'reload schema';

-- DOWN (Rollback reference - execute manually only if rolling back):
-- drop index if exists public.idx_feedback_retry;
-- alter table public.feedback drop constraint if exists feedback_email_attempts_check;
-- alter table public.feedback drop constraint if exists feedback_email_status_check;
-- alter table public.feedback
--   drop column if exists next_retry_at,
--   drop column if exists last_attempt_at,
--   drop column if exists last_email_error,
--   drop column if exists email_attempts,
--   drop column if exists email_status,
--   drop column if exists contact_email,
--   drop column if exists user_agent,
--   drop column if exists app_version;
-- alter table public.profiles drop column if exists push_enabled;
