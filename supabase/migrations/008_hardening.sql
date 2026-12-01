-- 008: hardening found during the security review.

-- 1. A teacher must never be able to hand a lesson to someone else or move it to another school.
create or replace function lessons_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and auth.uid() is not null and is_teacher() then
    new.teacher_id := auth.uid();
  end if;
  if tg_op = 'UPDATE' and auth.uid() is not null then
    new.teacher_id := old.teacher_id;
    new.school_id := old.school_id;
  end if;
  if new.status = 'published' and new.published_at is null then new.published_at := now(); end if;
  if new.status in ('draft', 'scheduled') then new.published_at := null; end if;
  return new;
end $$;

-- 2. Cap the size of a student's submitted answers (stops oversized payloads).
alter table exercise_submissions drop constraint if exists answers_size;
alter table exercise_submissions add constraint answers_size check (octet_length(answers::text) <= 100000);

-- 3. Signed-out visitors get nothing: no table access and no function access.
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon;
