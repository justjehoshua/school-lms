-- 011: flashcards. Teachers build decks; students study them and mark cards as known or still learning.

create table flashcard_decks (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  class_id uuid not null,
  subject_id uuid not null,
  title text not null check (char_length(title) between 2 and 120),
  description text check (char_length(description) <= 300),
  is_published boolean not null default false,
  created_by uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (class_id, subject_id) references class_subjects (class_id, subject_id) on delete cascade
);
create index flashcard_decks_class_idx on flashcard_decks (class_id, subject_id);
create trigger flashcard_decks_updated before update on flashcard_decks for each row execute function set_updated_at();

create table flashcards (
  id uuid primary key default gen_random_uuid(),
  deck_id uuid not null references flashcard_decks(id) on delete cascade,
  school_id uuid not null references schools(id) on delete cascade,
  position int not null default 0,
  front text not null check (char_length(front) between 1 and 500),
  back text not null check (char_length(back) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index flashcards_deck_idx on flashcards (deck_id, position);

create table flashcard_progress (
  student_id uuid not null references profiles(id) on delete cascade,
  card_id uuid not null references flashcards(id) on delete cascade,
  school_id uuid not null references schools(id) on delete cascade,
  known boolean not null,
  last_reviewed_at timestamptz not null default now(),
  primary key (student_id, card_id)
);

alter table flashcard_decks enable row level security;
alter table flashcards enable row level security;
alter table flashcard_progress enable row level security;

-- Decks: teachers see decks for what they teach, students see published decks for their class, admins see all.
create policy decks_read on flashcard_decks for select to authenticated using (
  school_id = current_school_id() and (
    is_admin()
    or (is_teacher() and teacher_teaches(class_id, subject_id))
    or (is_student() and is_published and student_in_class(class_id)))
);
create policy decks_delete on flashcard_decks for delete to authenticated
  using (school_id = current_school_id() and is_teacher() and teacher_teaches(class_id, subject_id));

-- Cards follow their deck: if you can see the deck, you can see its cards.
create policy cards_read on flashcards for select to authenticated using (
  school_id = current_school_id() and exists (select 1 from flashcard_decks d where d.id = flashcards.deck_id)
);

-- A student records progress only on cards they can see, and only for themselves.
create policy fprog_read on flashcard_progress for select to authenticated using (student_id = auth.uid());
create policy fprog_insert on flashcard_progress for insert to authenticated with check (
  student_id = auth.uid() and school_id = current_school_id() and is_student()
  and exists (select 1 from flashcards c where c.id = card_id)
);
create policy fprog_update on flashcard_progress for update to authenticated
  using (student_id = auth.uid())
  with check (student_id = auth.uid() and exists (select 1 from flashcards c where c.id = card_id));

-- Studying counts towards the learning streak.
create trigger flashcard_progress_activity after insert or update on flashcard_progress for each row execute function record_activity_day();

-- Save a deck and its cards in one all-or-nothing step. Cards that keep their id keep students' progress.
create or replace function save_flashcard_deck(
  p_deck uuid, p_class uuid, p_subject uuid, p_title text, p_description text, p_published boolean, p_cards jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  did uuid; sch uuid; c jsonb; i int := 0; cid uuid; v_front text; v_back text; kept uuid[] := '{}';
begin
  if not is_teacher() or not teacher_teaches(p_class, p_subject) then
    raise exception 'You do not teach this class and subject.' using errcode = '42501';
  end if;
  select school_id into sch from classes where id = p_class;
  if sch is distinct from current_school_id() then raise exception 'You cannot do that.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_title, ''))) < 2 then raise exception 'Give the deck a title.'; end if;
  if jsonb_typeof(p_cards) <> 'array' then raise exception 'Cards must be a list.'; end if;
  if jsonb_array_length(p_cards) > 300 then raise exception 'A deck can have at most 300 cards.'; end if;
  if p_published and jsonb_array_length(p_cards) = 0 then raise exception 'Add at least one card before publishing.'; end if;

  if p_deck is null then
    insert into flashcard_decks (school_id, class_id, subject_id, title, description, is_published, created_by)
    values (sch, p_class, p_subject, btrim(p_title), nullif(btrim(coalesce(p_description, '')), ''), p_published, auth.uid()) returning id into did;
  else
    select id into did from flashcard_decks where id = p_deck and class_id = p_class and subject_id = p_subject;
    if did is null then raise exception 'Deck not found.'; end if;
    update flashcard_decks set title = btrim(p_title), description = nullif(btrim(coalesce(p_description, '')), ''), is_published = p_published where id = did;
  end if;

  for c in select * from jsonb_array_elements(p_cards) loop
    v_front := btrim(coalesce(c ->> 'front', ''));
    v_back := btrim(coalesce(c ->> 'back', ''));
    if v_front = '' or v_back = '' then raise exception 'Card % needs both a front and a back.', i + 1; end if;
    if char_length(v_front) > 500 or char_length(v_back) > 1000 then raise exception 'Card % is too long.', i + 1; end if;
    cid := null;
    if nullif(c ->> 'id', '') is not null then
      select id into cid from flashcards where id = (c ->> 'id')::uuid and deck_id = did;
    end if;
    if cid is null then
      insert into flashcards (deck_id, school_id, position, front, back) values (did, sch, i, v_front, v_back) returning id into cid;
    else
      update flashcards set position = i, front = v_front, back = v_back where id = cid;
    end if;
    kept := kept || cid;
    i := i + 1;
  end loop;
  delete from flashcards where deck_id = did and not (id = any (kept));
  return did;
end $$;

-- Stats gain a "cards known" number (used by a new badge).
drop function if exists my_learning_stats();
create or replace function my_learning_stats()
returns table (current_streak int, longest_streak int, active_days int, lessons_completed int, exercises_submitted int, perfect_scores int, cards_known int)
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
      where s.student_id = auth.uid() and r.released and r.max_score > 0 and r.score >= r.max_score),
    (select count(*)::int from flashcard_progress where student_id = auth.uid() and known);
end $$;

revoke all on flashcard_decks, flashcards, flashcard_progress from anon;
revoke all on function save_flashcard_deck(uuid, uuid, uuid, text, text, boolean, jsonb), my_learning_stats() from public, anon;
grant execute on function save_flashcard_deck(uuid, uuid, uuid, text, text, boolean, jsonb), my_learning_stats() to authenticated;
