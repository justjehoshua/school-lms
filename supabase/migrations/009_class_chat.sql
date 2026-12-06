-- 009: moderated class group chat.
-- Rules baked into the database: text only, no direct messages, no links / emails / phone numbers,
-- slow mode, mutes, reports, teacher and admin moderation, and an audit copy of removed messages.
-- Nobody writes to these tables directly: all writes go through the functions below.

create table chat_settings (
  class_id uuid primary key references classes(id) on delete cascade,
  school_id uuid not null references schools(id) on delete cascade,
  enabled boolean not null default false,
  locked boolean not null default false,
  slow_mode_seconds int not null default 5 check (slow_mode_seconds between 0 and 60),
  updated_at timestamptz not null default now()
);
create trigger chat_settings_updated before update on chat_settings for each row execute function set_updated_at();

create table chat_messages (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  sender_id uuid not null references profiles(id) on delete cascade,
  sender_name text not null,
  sender_role user_role not null,
  body text not null check (char_length(body) <= 500),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references profiles(id) on delete set null
);
create index chat_messages_class_time_idx on chat_messages (class_id, created_at desc);
create index chat_messages_sender_idx on chat_messages (sender_id, created_at desc);

-- Original text of removed messages, visible to staff only (safeguarding record).
create table chat_message_audit (
  message_id uuid primary key references chat_messages(id) on delete cascade,
  school_id uuid not null references schools(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  original_body text not null,
  deleted_by uuid references profiles(id) on delete set null,
  reason text,
  deleted_at timestamptz not null default now()
);

create table chat_mutes (
  class_id uuid not null references classes(id) on delete cascade,
  student_id uuid not null references profiles(id) on delete cascade,
  school_id uuid not null references schools(id) on delete cascade,
  muted_until timestamptz not null,
  reason text,
  muted_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (class_id, student_id)
);

create table chat_reports (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  message_id uuid not null references chat_messages(id) on delete cascade,
  reporter_id uuid not null references profiles(id) on delete cascade,
  reason text check (char_length(reason) <= 300),
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now(),
  resolved_by uuid references profiles(id) on delete set null,
  resolved_at timestamptz,
  unique (message_id, reporter_id)
);
create index chat_reports_class_idx on chat_reports (class_id, status);

-- Words the school does not want in the chat. Plain words only (letters, numbers, spaces).
create table chat_blocked_words (
  school_id uuid not null references schools(id) on delete cascade,
  word text not null check (word ~ '^[a-z0-9]+( [a-z0-9]+)*$' and char_length(word) between 2 and 40),
  primary key (school_id, word)
);

-- helpers ------------------------------------------------------------------
create or replace function teacher_in_class(p_class uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_teacher() and exists (select 1 from teacher_assignments where teacher_id = auth.uid() and class_id = p_class)
$$;

create or replace function can_moderate_chat(p_class uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select teacher_in_class(p_class)
      or (is_admin() and exists (select 1 from classes c where c.id = p_class and c.school_id = current_school_id()))
$$;

create or replace function chat_enabled(p_class uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select enabled from chat_settings where class_id = p_class), false)
$$;

-- row level security: read-only for the app, writes only through the functions below ------
alter table chat_settings enable row level security;
alter table chat_messages enable row level security;
alter table chat_message_audit enable row level security;
alter table chat_mutes enable row level security;
alter table chat_reports enable row level security;
alter table chat_blocked_words enable row level security;

create policy chat_settings_read on chat_settings for select to authenticated using (
  school_id = current_school_id() and (can_moderate_chat(class_id) or (is_student() and student_in_class(class_id)))
);
create policy chat_messages_read on chat_messages for select to authenticated using (
  school_id = current_school_id() and (
    can_moderate_chat(class_id)
    or (is_student() and student_in_class(class_id) and chat_enabled(class_id))
  )
);
create policy chat_audit_read on chat_message_audit for select to authenticated using (school_id = current_school_id() and can_moderate_chat(class_id));
create policy chat_mutes_read on chat_mutes for select to authenticated using (
  school_id = current_school_id() and (can_moderate_chat(class_id) or student_id = auth.uid())
);
create policy chat_reports_read on chat_reports for select to authenticated using (school_id = current_school_id() and can_moderate_chat(class_id));
create policy chat_words_admin on chat_blocked_words for all to authenticated
  using (is_admin() and school_id = current_school_id()) with check (is_admin() and school_id = current_school_id());

-- posting --------------------------------------------------------------------
create or replace function chat_post(p_class uuid, p_body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me profiles%rowtype; s chat_settings%rowtype; body text := btrim(coalesce(p_body, ''));
  last_at timestamptz; recent int; display text; first_name text; last_name text; new_id uuid; w text;
begin
  select * into me from profiles where id = auth.uid() and is_active;
  if not found then raise exception 'You are not signed in.' using errcode = '42501'; end if;

  if me.role = 'student' then
    if not student_in_class(p_class) then raise exception 'You are not in this class.' using errcode = '42501'; end if;
  elsif me.role = 'teacher' then
    if not teacher_in_class(p_class) then raise exception 'You do not teach this class.' using errcode = '42501'; end if;
  else
    raise exception 'Administrators can read and moderate the chat but not post in it.' using errcode = '42501';
  end if;

  select * into s from chat_settings where class_id = p_class;
  if not found or not s.enabled then raise exception 'The class chat is not open.'; end if;
  if s.locked and me.role = 'student' then raise exception 'Your teacher has paused the chat for now.'; end if;
  if me.role = 'student' and exists (select 1 from chat_mutes where class_id = p_class and student_id = me.id and muted_until > now()) then
    raise exception 'You cannot send messages right now.';
  end if;

  if char_length(body) = 0 then raise exception 'Write a message first.'; end if;
  if char_length(body) > 500 then raise exception 'Messages can be at most 500 characters.'; end if;

  if body ~* '(https?://|www\.|\.(com|net|org|io|ng|co|me|ly|gg)(/|\s|$))'
     or body ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
     or body ~ '(\d[\s-]*){9,}' then
    raise exception 'For safety, please do not share links, email addresses or phone numbers.';
  end if;

  if me.role = 'student' and s.slow_mode_seconds > 0 then
    select max(created_at) into last_at from chat_messages where class_id = p_class and sender_id = me.id;
    if last_at is not null and last_at > now() - make_interval(secs => s.slow_mode_seconds) then
      raise exception 'Slow down a little. Wait a few seconds before sending again.';
    end if;
  end if;
  select count(*) into recent from chat_messages where sender_id = me.id and created_at > now() - interval '5 minutes';
  if recent >= 40 then raise exception 'You are sending messages too fast. Take a short break.'; end if;

  for w in select word from chat_blocked_words where school_id = me.school_id loop
    if lower(body) ~ ('\m' || w || '\M') then raise exception 'Please keep the chat kind and friendly. That message was not sent.'; end if;
  end loop;

  first_name := split_part(btrim(me.full_name), ' ', 1);
  last_name := regexp_replace(btrim(me.full_name), '^.*\s', '');
  display := case
    when me.role = 'student' and last_name <> first_name then first_name || ' ' || upper(left(last_name, 1)) || '.'
    when me.role = 'student' then first_name
    else me.full_name end;

  insert into chat_messages (school_id, class_id, sender_id, sender_name, sender_role, body)
  values (me.school_id, p_class, me.id, display, me.role, body) returning id into new_id;
  return new_id;
end $$;

-- removing a message (own message, or any message if you moderate the class) ------------------
create or replace function chat_delete_message(p_message uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare m chat_messages%rowtype;
begin
  select * into m from chat_messages where id = p_message;
  if not found then raise exception 'Message not found.'; end if;
  if not (m.sender_id = auth.uid() or can_moderate_chat(m.class_id)) then raise exception 'You cannot remove this message.' using errcode = '42501'; end if;
  if m.deleted_at is not null then return; end if;
  insert into chat_message_audit (message_id, school_id, class_id, original_body, deleted_by, reason)
  values (m.id, m.school_id, m.class_id, m.body, auth.uid(), left(coalesce(p_reason, ''), 200)) on conflict do nothing;
  update chat_messages set body = '', deleted_at = now(), deleted_by = auth.uid() where id = m.id;
  update chat_reports set status = 'resolved', resolved_by = auth.uid(), resolved_at = now() where message_id = m.id and status = 'open';
end $$;

create or replace function chat_report_message(p_message uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare m chat_messages%rowtype;
begin
  select * into m from chat_messages where id = p_message;
  if not found or not is_student() or not student_in_class(m.class_id) then raise exception 'You cannot report this message.' using errcode = '42501'; end if;
  if m.sender_id = auth.uid() then raise exception 'You cannot report your own message.'; end if;
  insert into chat_reports (school_id, class_id, message_id, reporter_id, reason)
  values (m.school_id, m.class_id, m.id, auth.uid(), left(nullif(btrim(coalesce(p_reason, '')), ''), 300)) on conflict do nothing;
end $$;

create or replace function chat_resolve_report(p_report uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r chat_reports%rowtype;
begin
  select * into r from chat_reports where id = p_report;
  if not found or not can_moderate_chat(r.class_id) then raise exception 'You cannot do that.' using errcode = '42501'; end if;
  update chat_reports set status = 'resolved', resolved_by = auth.uid(), resolved_at = now() where id = p_report;
end $$;

create or replace function chat_mute(p_class uuid, p_student uuid, p_minutes int, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare sch uuid;
begin
  if not can_moderate_chat(p_class) then raise exception 'You cannot do that.' using errcode = '42501'; end if;
  if p_minutes < 1 or p_minutes > 10080 then raise exception 'Choose a mute length between 1 minute and 7 days.'; end if;
  select school_id into sch from classes where id = p_class;
  if not exists (select 1 from enrollments where student_id = p_student and class_id = p_class) then raise exception 'That student is not in this class.'; end if;
  insert into chat_mutes (class_id, student_id, school_id, muted_until, reason, muted_by)
  values (p_class, p_student, sch, now() + make_interval(mins => p_minutes), left(p_reason, 200), auth.uid())
  on conflict (class_id, student_id) do update set muted_until = excluded.muted_until, reason = excluded.reason, muted_by = excluded.muted_by;
end $$;

create or replace function chat_unmute(p_class uuid, p_student uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not can_moderate_chat(p_class) then raise exception 'You cannot do that.' using errcode = '42501'; end if;
  delete from chat_mutes where class_id = p_class and student_id = p_student;
end $$;

create or replace function chat_set_settings(p_class uuid, p_enabled boolean, p_locked boolean, p_slow int) returns void
language plpgsql security definer set search_path = public as $$
declare sch uuid;
begin
  if not can_moderate_chat(p_class) then raise exception 'You cannot change this chat.' using errcode = '42501'; end if;
  if p_slow < 0 or p_slow > 60 then raise exception 'Slow mode must be between 0 and 60 seconds.'; end if;
  select school_id into sch from classes where id = p_class;
  insert into chat_settings (class_id, school_id, enabled, locked, slow_mode_seconds) values (p_class, sch, p_enabled, p_locked, p_slow)
  on conflict (class_id) do update set enabled = excluded.enabled, locked = excluded.locked, slow_mode_seconds = excluded.slow_mode_seconds;
end $$;

-- housekeeping: remove old messages (run by hand, or schedule with pg_cron) --------------------
create or replace function chat_purge_old(p_days int default 30) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from chat_messages where created_at < now() - make_interval(days => p_days);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function chat_purge_old(int) from public, anon, authenticated;
-- select cron.schedule('chat-purge', '0 3 * * *', 'select chat_purge_old(30)');

-- permissions ------------------------------------------------------------------------------------
revoke all on chat_settings, chat_messages, chat_message_audit, chat_mutes, chat_reports, chat_blocked_words from anon;
revoke all on function teacher_in_class(uuid), can_moderate_chat(uuid), chat_enabled(uuid) from public, anon;
grant execute on function teacher_in_class(uuid), can_moderate_chat(uuid), chat_enabled(uuid) to authenticated;
revoke all on function chat_post(uuid, text), chat_delete_message(uuid, text), chat_report_message(uuid, text), chat_resolve_report(uuid),
  chat_mute(uuid, uuid, int, text), chat_unmute(uuid, uuid), chat_set_settings(uuid, boolean, boolean, int) from public, anon;
grant execute on function chat_post(uuid, text), chat_delete_message(uuid, text), chat_report_message(uuid, text), chat_resolve_report(uuid),
  chat_mute(uuid, uuid, int, text), chat_unmute(uuid, uuid), chat_set_settings(uuid, boolean, boolean, int) to authenticated;

-- live updates ---------------------------------------------------------------------------------
do $$ begin
  alter publication supabase_realtime add table chat_messages;
exception when duplicate_object then null;
end $$;
