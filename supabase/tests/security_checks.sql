-- SECURITY CHECKS. Run in the Supabase SQL Editor.
-- Step 1: paste this whole file and click Run (it creates a test function).
-- Step 2: in a NEW query run:   select * from run_security_checks();
-- Step 3: every row should say PASS (or SKIPPED if you have no data for that check yet).
-- Step 4: when finished, remove it:   drop function run_security_checks();
-- It pretends to be a real student, a real teacher and a signed-out visitor, using your existing data.
-- Nothing is changed: every write attempt is rolled back.

create or replace function run_security_checks()
returns table (check_name text, result text, detail text)
language plpgsql as $$
declare
  stu uuid; tch uuid; lid uuid; owner_id uuid;
  sch uuid; cls uuid; subj uuid; sess uuid; trm uuid;
  n bigint; ok boolean; t text;
begin
  select cs.school_id, cs.class_id, cs.subject_id into sch, cls, subj from class_subjects cs limit 1;
  select id into sess from academic_sessions limit 1;
  select id into trm from terms limit 1;
  select p.id into stu from profiles p where p.role = 'student' and p.is_active and exists (select 1 from enrollments e where e.student_id = p.id) limit 1;
  select p.id into tch from profiles p where p.role = 'teacher' and p.is_active and exists (select 1 from teacher_assignments a where a.teacher_id = p.id) limit 1;

  ---------------------------------------------------------------- STUDENT
  if stu is null then
    check_name := 'Student checks'; result := 'SKIPPED'; detail := 'No student placed in a class yet.'; return next;
  else
    perform set_config('request.jwt.claims', json_build_object('sub', stu, 'role', 'authenticated')::text, true);
    set local role authenticated;

    select count(*) into n from lessons where status in ('draft', 'archived');
    check_name := 'Student cannot see draft or archived lessons'; result := case when n = 0 then 'PASS' else 'FAIL' end; detail := n || ' visible'; return next;

    select count(*) into n from lessons where status = 'scheduled' and publish_at > now();
    check_name := 'Student cannot see lessons that have not opened yet'; result := case when n = 0 then 'PASS' else 'FAIL' end; detail := n || ' visible'; return next;

    select count(*) into n from lessons where not student_in_class(class_id);
    check_name := 'Student cannot see other classes'' lessons'; result := case when n = 0 then 'PASS' else 'FAIL' end; detail := n || ' visible'; return next;

    select count(*) into n from lesson_slides s where not can_read_lesson(s.lesson_id);
    check_name := 'Student cannot read slides of lessons they cannot open'; result := case when n = 0 then 'PASS' else 'FAIL' end; detail := n || ' visible'; return next;

    select count(*) into n from exercise_question_keys;
    check_name := 'Student cannot read exercise answer keys'; result := case when n = 0 then 'PASS' else 'FAIL' end; detail := n || ' visible'; return next;

    select count(*) into n from exercise_results where released = false;
    check_name := 'Student cannot read results before release'; result := case when n = 0 then 'PASS' else 'FAIL' end; detail := n || ' visible'; return next;

    select count(*) into n from exercise_submissions where student_id <> stu;
    check_name := 'Student cannot read other students'' submissions'; result := case when n = 0 then 'PASS' else 'FAIL' end; detail := n || ' visible'; return next;

    select count(*) into n from student_progress where student_id <> stu;
    check_name := 'Student cannot read other students'' progress'; result := case when n = 0 then 'PASS' else 'FAIL' end; detail := n || ' visible'; return next;

    select count(*) into n from profiles where id <> stu;
    check_name := 'Student cannot read other people''s profiles'; result := case when n = 0 then 'PASS' else 'FAIL' end; detail := n || ' visible'; return next;

    check_name := 'Student cannot create a lesson'; detail := 'blocked';
    begin
      insert into lessons (school_id, class_id, subject_id, session_id, term_id, title, teacher_id) values (sch, cls, subj, sess, trm, 'security test', stu);
      raise exception 'TEST_SUCCEEDED';
    exception
      when insufficient_privilege then ok := true;
      when others then if sqlerrm = 'TEST_SUCCEEDED' then ok := false; detail := 'The insert was allowed!'; else ok := null; detail := sqlerrm; end if;
    end;
    result := case when ok is null then 'INCONCLUSIVE' when ok then 'PASS' else 'FAIL' end; return next;

    check_name := 'Student cannot promote themselves to admin'; detail := 'blocked';
    begin
      update profiles set role = 'admin' where id = stu;
      raise exception 'TEST_SUCCEEDED';
    exception
      when insufficient_privilege then ok := true;
      when others then if sqlerrm = 'TEST_SUCCEEDED' then ok := false; detail := 'The change was allowed!'; else ok := null; detail := sqlerrm; end if;
    end;
    result := case when ok is null then 'INCONCLUSIVE' when ok then 'PASS' else 'FAIL' end; return next;

    check_name := 'Student cannot edit any lesson'; detail := '0 rows changed';
    begin
      update lessons set title = title || ' x';
      get diagnostics n = row_count;
      ok := (n = 0); detail := n || ' rows changed';
      raise exception 'TEST_DONE';
    exception when others then if sqlerrm <> 'TEST_DONE' then ok := null; detail := sqlerrm; end if;
    end;
    result := case when ok is null then 'INCONCLUSIVE' when ok then 'PASS' else 'FAIL' end; return next;

    check_name := 'Student cannot create or change exercises'; detail := 'blocked';
    begin
      perform save_exercise(gen_random_uuid(), null, 'test', 'immediate', false, null);
      raise exception 'TEST_SUCCEEDED';
    exception
      when insufficient_privilege then ok := true;
      when others then if sqlerrm = 'TEST_SUCCEEDED' then ok := false; detail := 'The call was allowed!'; else ok := null; detail := sqlerrm; end if;
    end;
    result := case when ok is null then 'INCONCLUSIVE' when ok then 'PASS' else 'FAIL' end; return next;

    reset role;
  end if;

  ---------------------------------------------------------------- TEACHER
  if tch is null then
    check_name := 'Teacher checks'; result := 'SKIPPED'; detail := 'No teacher with an assignment yet.'; return next;
  else
    perform set_config('request.jwt.claims', json_build_object('sub', tch, 'role', 'authenticated')::text, true);
    set local role authenticated;

    select count(*) into n from lessons l where not exists (select 1 from teacher_assignments a where a.teacher_id = tch and a.class_id = l.class_id and a.subject_id = l.subject_id);
    check_name := 'Teacher cannot see lessons outside their assignments'; result := case when n = 0 then 'PASS' else 'FAIL' end; detail := n || ' visible'; return next;

    check_name := 'Teacher cannot edit lessons outside their assignments'; detail := '0 rows changed';
    begin
      update lessons l set title = l.title where not exists (select 1 from teacher_assignments a where a.teacher_id = tch and a.class_id = l.class_id and a.subject_id = l.subject_id);
      get diagnostics n = row_count;
      ok := (n = 0); detail := n || ' rows changed';
      raise exception 'TEST_DONE';
    exception when others then if sqlerrm <> 'TEST_DONE' then ok := null; detail := sqlerrm; end if;
    end;
    result := case when ok is null then 'INCONCLUSIVE' when ok then 'PASS' else 'FAIL' end; return next;

    select count(*) into n from teacher_assignments where teacher_id <> tch;
    check_name := 'Teacher cannot see other teachers'' assignments'; result := case when n = 0 then 'PASS' else 'FAIL' end; detail := n || ' visible'; return next;

    select count(*) into n from profiles where role = 'student' and not teacher_has_student(id);
    check_name := 'Teacher cannot see students outside their classes'; result := case when n = 0 then 'PASS' else 'FAIL' end; detail := n || ' visible'; return next;

    select count(*) into n from exercise_question_keys k where not exists (select 1 from exercise_questions q join exercises e on e.id = q.exercise_id where q.id = k.question_id and can_manage_lesson(e.lesson_id));
    check_name := 'Teacher cannot read answer keys of other teachers'' exercises'; result := case when n = 0 then 'PASS' else 'FAIL' end; detail := n || ' visible'; return next;

    check_name := 'Teacher cannot create user accounts'; detail := 'blocked';
    begin
      insert into profiles (id, school_id, role, full_name) values (gen_random_uuid(), sch, 'admin', 'security test');
      raise exception 'TEST_SUCCEEDED';
    exception
      when insufficient_privilege then ok := true;
      when others then if sqlerrm = 'TEST_SUCCEEDED' then ok := false; detail := 'The insert was allowed!'; else ok := null; detail := sqlerrm; end if;
    end;
    result := case when ok is null then 'INCONCLUSIVE' when ok then 'PASS' else 'FAIL' end; return next;

    check_name := 'Teacher cannot promote themselves to admin'; detail := 'blocked';
    begin
      update profiles set role = 'admin' where id = tch;
      raise exception 'TEST_SUCCEEDED';
    exception
      when insufficient_privilege then ok := true;
      when others then if sqlerrm = 'TEST_SUCCEEDED' then ok := false; detail := 'The change was allowed!'; else ok := null; detail := sqlerrm; end if;
    end;
    result := case when ok is null then 'INCONCLUSIVE' when ok then 'PASS' else 'FAIL' end; return next;

    select id into lid from lessons where teacher_id = tch limit 1;
    if lid is null then
      check_name := 'Teacher cannot give a lesson to someone else'; result := 'SKIPPED'; detail := 'This teacher has no lessons yet.'; return next;
    else
      check_name := 'Teacher cannot give a lesson to someone else'; detail := 'owner unchanged';
      begin
        update lessons set teacher_id = coalesce(stu, gen_random_uuid()) where id = lid;
        select teacher_id into owner_id from lessons where id = lid;
        ok := (owner_id = tch); detail := case when ok then 'owner unchanged' else 'owner was changed!' end;
        raise exception 'TEST_DONE';
      exception when others then if sqlerrm <> 'TEST_DONE' then ok := null; detail := sqlerrm; end if;
      end;
      result := case when ok is null then 'INCONCLUSIVE' when ok then 'PASS' else 'FAIL' end; return next;
    end if;

    reset role;
  end if;

  ---------------------------------------------------------------- SIGNED-OUT VISITOR
  set local role anon;
  foreach t in array array['lessons', 'lesson_slides', 'profiles', 'student_progress', 'exercises', 'exercise_question_keys', 'exercise_results', 'staff_directory', 'schools'] loop
    check_name := 'Signed-out visitor cannot read ' || t;
    begin
      execute format('select count(*) from %I', t) into n;
      ok := (n = 0); detail := n || ' visible';
    exception when insufficient_privilege then ok := true; detail := 'permission denied';
    end;
    result := case when ok then 'PASS' else 'FAIL' end; return next;
  end loop;

  check_name := 'Signed-out visitor cannot submit exercises'; detail := 'blocked';
  begin
    perform submit_exercise(gen_random_uuid(), '{}'::jsonb);
    raise exception 'TEST_SUCCEEDED';
  exception
    when insufficient_privilege then ok := true;
    when others then if sqlerrm = 'TEST_SUCCEEDED' then ok := false; detail := 'The call was allowed!'; else ok := null; detail := sqlerrm; end if;
  end;
  result := case when ok is null then 'INCONCLUSIVE' when ok then 'PASS' else 'FAIL' end; return next;

  reset role;
end $$;

revoke all on function run_security_checks() from public, anon, authenticated;
