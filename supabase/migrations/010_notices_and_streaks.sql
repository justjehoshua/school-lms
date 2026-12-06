-- 010: notice board, learning streaks and badges.
-- Streaks come from a log that only the database writes (via triggers), so students cannot fake them.

-- helper: may this person manage notices for this class? (a teacher of the class, or an admin of the school)
create or replace function can_manage_class(p_class uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select teacher_in_class(p_class)
      or (is_admin() and exists (select 1 from classes c where c.id = p_class and c.school_id = current_school_id()))
$$;

-- notice board -----------------------------------------------------------------
create table announcements (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  class_id uuid references classes(id) on delete cascade,          -- null = the whole school
  author_id uuid not null references profiles(id) on delete cascade,
  author_name text not null,
  title text not null check (char_length(title) between 2 and 120),
  body text not null check (char_length(body) between 1 and 2000),
  pinned boolean not null default false,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index announcements_school_idx on announcements (school_id, class_id, created_at desc);
create trigger announcements_updated before update on announcements for each row execute function set_updated_at();

-- Who wrote it and which school it belongs to are set by the database, never by the browser.
create or replace function announcements_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.author_id := auth.uid();
    new.school_id := current_school_id();
    select full_name into new.author_name from profiles where id = auth.uid();
  else
    new.author_id := old.author_id; new.author_name := old.author_name;
    new.school_id := old.school_id; new.class_id := old.class_id;
  end if;
  return new;
end $$;
create trigger announcements_guard_trg before insert or update on announcements for each row execute function announcements_guard();

alter table announcements enable row level security;

create policy announcements_read on announcements for select to authenticated using (
  school_id = current_school_id()
  and (expires_at is null or expires_at > now() or author_id = auth.uid() or is_admin())
  and (class_id is null or can_manage_class(class_id) or (is_student() and student_in_class(class_id)))
);
create policy announcements_insert on announcements for insert to authenticated with check (
  (class_id is null and is_admin()) or (class_id is not null and can_manage_class(class_id))
);
create policy announcements_update on announcements for update to authenticated
  using (school_id = current_school_id() and (author_id = auth.uid() or is_admin()))
  with check (school_id = current_school_id() and (author_id = auth.uid() or is_admin()));
create policy announcements_delete on announcements for delete to authenticated
  using (school_id = current_school_id() and (author_id = auth.uid() or is_admin()));

-- learning activity log ---------------------------------------------------------
create table student_activity_days (
  student_id uuid not null references profiles(id) on delete cascade,
  school_id uuid not null references schools(id) on delete cascade,
  day date not null,
  primary key (student_id, day)
);
alter table student_activity_days enable row level security;
create policy activity_own on student_activity_days for select to authenticated using (student_id = auth.uid());

create or replace function record_activity_day() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into student_activity_days (student_id, school_id, day)
  values (new.student_id, new.school_id, (now() at time zone 'UTC')::date) on conflict do nothing;
  return new;
end $$;
create trigger student_progress_activity after insert or update on student_progress for each row execute function record_activity_day();
create trigger submissions_activity after insert on exercise_submissions for each row execute function record_activity_day();

-- count what students have already done so streaks do not start from zero
insert into student_activity_days (student_id, school_id, day)
  select student_id, school_id, (last_opened_at at time zone 'UTC')::date from student_progress on conflict do nothing;
insert into student_activity_days (student_id, school_id, day)
  select student_id, school_id, (submitted_at at time zone 'UTC')::date from exercise_submissions on conflict do nothing;

-- the student's own numbers; badges are worked out from these in the app -------------------
create or replace function my_learning_stats()
returns table (current_streak int, longest_streak int, active_days int, lessons_completed int, exercises_submitted int, perfect_scores int)
language plpgsql stable set search_path = public as $$
declare today date := (now() at time zone 'UTC')::date; longest int; cur int;
begin
  with d as (
    select day, day - (row_number() over (order by day))::int as grp from student_activity_days where student_id = auth.uid()
  ), runs as (select max(day) as e, count(*)::int as n from d group by grp)
  select coalesce(max(n), 0), coalesce(max(n) filter (where e >= today - 1), 0) into longest, cur from runs;

  return query select cur, longest,
    (select count(*)::int from student_activity_days where student_id = auth.uid()),
    (select count(*)::int from student_progress where student_id = auth.uid() and completed),
    (select count(*)::int from exercise_submissions where student_id = auth.uid()),
    (select count(*)::int from exercise_results r join exercise_submissions s on s.id = r.submission_id
      where s.student_id = auth.uid() and r.released and r.max_score > 0 and r.score >= r.max_score);
end $$;

-- permissions ---------------------------------------------------------------------------------
revoke all on announcements, student_activity_days from anon;
revoke all on function can_manage_class(uuid), my_learning_stats() from public, anon;
grant execute on function can_manage_class(uuid), my_learning_stats() to authenticated;
