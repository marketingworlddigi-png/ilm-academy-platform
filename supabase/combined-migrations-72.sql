-- Migration 72 for the Ilm Academy Platform: one-to-one classes (a batch of one student), a one-step setup, and a list of students waiting for a class.
-- Paste all of this into the Supabase SQL editor and run it. It is safe to run twice.

-- ===== 20261231000072_one_to_one_classes.sql =====
-- Migration 72: one-to-one classes. A one-to-one class is a batch of exactly one student (kind = 'one_to_one'), so everything that already
-- works for a batch (the timetable, the join link, attendance, notes, the teacher's list) works for it with no second system.
-- New here: the kind on a batch, one function that sets up a one-to-one class in one step (batch + place the student + weekly classes,
-- all or nothing), the list of students who are enrolled but have no class yet, and the kind in what a student reads about their batches.
-- Safe to run twice.

alter table public.academy_batches add column if not exists kind text not null default 'group';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'academy_batches_kind_check') then
    alter table public.academy_batches add constraint academy_batches_kind_check check (kind in ('group', 'one_to_one'));
  end if;
  -- A one-to-one class holds one student and never fills itself from a course.
  if not exists (select 1 from pg_constraint where conname = 'academy_batches_one_to_one_check') then
    alter table public.academy_batches add constraint academy_batches_one_to_one_check check (kind <> 'one_to_one' or (capacity = 1 and not auto_fill));
  end if;
end $$;

-- A batch stays what it was made as: turning a group into a one-to-one class (or back) would strand students.
create or replace function public.academy_batches_kind_fixed() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.kind is distinct from old.kind then raise exception 'A batch cannot change between a group and a one-to-one class' using errcode = '22023'; end if;
  return new;
end $$;
drop trigger if exists academy_batches_kind_fixed on public.academy_batches;
create trigger academy_batches_kind_fixed before update on public.academy_batches for each row execute function public.academy_batches_kind_fixed();

-- ---------------------------------------------------------------------------------------------- save_batch
-- Same as migration 50, plus: editing a one-to-one class keeps its limit at 1 and keeps it from filling itself.
create or replace function public.save_batch(
  p_academy uuid, p_id uuid default null, p_name text default null, p_course uuid default null, p_teacher uuid default null,
  p_join_url text default null, p_starts_on date default null, p_ends_on date default null, p_capacity integer default null,
  p_description text default null, p_status text default 'open', p_auto_fill boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id; v_name text := nullif(trim(coalesce(p_name, '')), ''); v_url text := nullif(trim(coalesce(p_join_url, '')), '');
  v_desc text := nullif(trim(coalesce(p_description, '')), ''); v_old public.academy_batches%rowtype; v_active integer;
  v_auto boolean := coalesce(p_auto_fill, false); v_cap integer := p_capacity;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v_id is not null then
    select * into v_old from public.academy_batches where id = v_id and academy_id = p_academy for update;
    if not found then raise exception 'Batch not found' using errcode = 'P0002'; end if;
    if v_old.kind = 'one_to_one' then v_cap := 1; v_auto := false; end if;
  end if;
  if v_name is null or char_length(v_name) not between 2 and 80 then raise exception 'Give the batch a name of 2 to 80 characters' using errcode = '22023'; end if;
  if v_url is not null and not public.is_https_link(v_url) then raise exception 'The class link must start with https://' using errcode = '22023'; end if;
  if p_status not in ('open', 'running', 'finished', 'archived') then raise exception 'Choose open, running, finished or archived' using errcode = '22023'; end if;
  if p_starts_on is not null and p_ends_on is not null and p_ends_on < p_starts_on then raise exception 'The end date is before the start date' using errcode = '22023'; end if;
  if p_course is not null and not exists (select 1 from public.courses where id = p_course and academy_id = p_academy and deleted_at is null) then
    raise exception 'That course does not belong to this academy' using errcode = '22023';
  end if;
  if v_auto and p_course is null then raise exception 'Choose a course first. A batch fills itself only with students of one course.' using errcode = '22023'; end if;
  if p_status not in ('open', 'running') then v_auto := false; end if;   -- a finished or archived batch takes nobody new
  if p_teacher is not null and not exists (
    select 1 from public.memberships where academy_id = p_academy and user_id = p_teacher and status = 'active' and role in ('instructor', 'academy_admin', 'academy_owner')
  ) then raise exception 'Choose a teacher from this academy''s team' using errcode = '22023'; end if;
  if v_id is not null and v_cap is not null then
    select count(*) into v_active from public.batch_students where batch_id = v_id and status = 'active';
    if v_cap < v_active then raise exception 'This batch already has % students. Raise the limit or remove some first.', v_active using errcode = '22023'; end if;
  end if;
  if exists (select 1 from public.academy_batches where academy_id = p_academy and lower(name) = lower(v_name) and status <> 'archived'
             and p_status <> 'archived' and id is distinct from v_id) then
    raise exception 'You already have a batch called "%". Choose another name.', v_name using errcode = '23505';
  end if;

  if v_id is null then
    insert into public.academy_batches (academy_id, course_id, name, description, teacher_id, join_url, starts_on, ends_on, capacity, status, auto_fill, created_by)
    values (p_academy, p_course, v_name, v_desc, p_teacher, v_url, p_starts_on, p_ends_on, v_cap, p_status, v_auto, auth.uid()) returning id into v_id;
  else
    update public.academy_batches set course_id = p_course, name = v_name, description = v_desc, teacher_id = p_teacher, join_url = v_url,
      starts_on = p_starts_on, ends_on = p_ends_on, capacity = v_cap, status = p_status, auto_fill = v_auto where id = v_id;
  end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, case when p_id is null then 'batch.created' else 'batch.updated' end, 'batch', v_id::text,
          jsonb_build_object('name', v_name, 'status', p_status, 'auto_fill', v_auto));
  return v_id;
end $$;

-- ---------------------------------------------------------------------------------------------- setup_one_to_one
-- One step: the one-to-one class, the student placed in it (and enrolled in the course), and the weekly classes on the timetable.
-- If any part is refused (a bad link, a teacher outside the team, a clash with a class the teacher already has) nothing is kept.
create or replace function public.setup_one_to_one(
  p_academy uuid, p_student uuid, p_course uuid, p_teacher uuid, p_weekdays integer[], p_start_time time,
  p_join_url text default null, p_minutes integer default 30, p_from date default current_date, p_weeks integer default 12,
  p_timezone text default 'Asia/Karachi', p_title text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_url text := nullif(trim(coalesce(p_join_url, '')), ''); v_student text; v_course text; v_batch uuid; v_name text; v_base text; v_try integer := 1;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.memberships m where m.academy_id = p_academy and m.user_id = p_student and m.role = 'student' and m.status = 'active') then
    raise exception 'Only active students of this academy can have a one-to-one class' using errcode = '22023';
  end if;
  select c.title into v_course from public.courses c where c.id = p_course and c.academy_id = p_academy and c.deleted_at is null;
  if not found then raise exception 'Choose a course of this academy' using errcode = '22023'; end if;
  if p_teacher is null or not exists (
    select 1 from public.memberships where academy_id = p_academy and user_id = p_teacher and status = 'active' and role in ('instructor', 'academy_admin', 'academy_owner')
  ) then raise exception 'Choose a teacher from this academy''s team' using errcode = '22023'; end if;
  if v_url is not null and not public.is_https_link(v_url) then raise exception 'The class link must start with https://' using errcode = '22023'; end if;
  if exists (
    select 1 from public.batch_students bs join public.academy_batches b on b.id = bs.batch_id
    where bs.student_id = p_student and bs.status = 'active' and b.academy_id = p_academy and b.kind = 'one_to_one'
      and b.course_id = p_course and b.status <> 'archived'
  ) then raise exception 'This student already has a one-to-one class for that course' using errcode = '23505'; end if;

  select coalesce(nullif(trim(p.full_name), ''), 'Student') into v_student from public.profiles p where p.id = p_student;
  v_student := coalesce(v_student, 'Student');
  v_base := left('One-to-one: ' || v_student || ' (' || v_course || ')', 74);
  v_name := v_base;
  while exists (select 1 from public.academy_batches where academy_id = p_academy and lower(name) = lower(v_name) and status <> 'archived') loop
    v_try := v_try + 1;
    v_name := v_base || ' ' || v_try;
    if v_try > 50 then raise exception 'Could not find a free name for this class' using errcode = '23505'; end if;
  end loop;

  insert into public.academy_batches (academy_id, course_id, name, teacher_id, join_url, starts_on, capacity, status, auto_fill, kind, created_by)
  values (p_academy, p_course, v_name, p_teacher, v_url, p_from, 1, 'running', false, 'one_to_one', auth.uid()) returning id into v_batch;

  perform public.place_student(p_academy, p_student, p_course, v_batch);
  perform public.schedule_sessions(v_batch, coalesce(nullif(trim(coalesce(p_title, '')), ''), v_course), p_weekdays, p_start_time, p_minutes, p_from, p_weeks, p_timezone, null);

  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'one_to_one.setup', 'batch', v_batch::text, jsonb_build_object('student', p_student, 'course', p_course, 'teacher', p_teacher));
  return v_batch;
end $$;
revoke execute on function public.setup_one_to_one(uuid, uuid, uuid, uuid, integer[], time, text, integer, date, integer, text, text) from public, anon;
grant execute on function public.setup_one_to_one(uuid, uuid, uuid, uuid, integer[], time, text, integer, date, integer, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------- waiting_for_class
-- Students enrolled in a course who sit in no batch for it yet: the people the office still has to place.
create or replace function public.waiting_for_class(p_academy uuid)
returns table (student_id uuid, full_name text, roll_code text, course_id uuid, course_title text, enrolled_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'classes') or public.has_scope(p_academy, 'students')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
  select e.user_id, coalesce(p.full_name, '')::text, m.roll_code::text, e.course_id, c.title::text, e.enrolled_at
  from public.enrollments e
  join public.courses c on c.id = e.course_id and c.academy_id = p_academy and c.deleted_at is null
  join public.memberships m on m.academy_id = p_academy and m.user_id = e.user_id and m.role = 'student' and m.status = 'active'
  left join public.profiles p on p.id = e.user_id
  where e.status = 'active'
    and not exists (
      select 1 from public.batch_students bs join public.academy_batches b on b.id = bs.batch_id
      where bs.student_id = e.user_id and bs.status = 'active' and b.academy_id = p_academy and b.course_id = e.course_id and b.status <> 'archived'
    )
  order by e.enrolled_at, e.user_id;
end $$;
revoke execute on function public.waiting_for_class(uuid) from public, anon;
grant execute on function public.waiting_for_class(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------- my_batches
-- Same as migration 67, plus the kind, so a student is told "Your one-to-one class" and not "a batch".
drop function if exists public.my_batches(uuid);
create function public.my_batches(p_academy uuid)
returns table (batch_id uuid, batch_name text, course_title text, teacher_name text, next_class timestamptz, batch_kind text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.is_academy_student(p_academy) then return; end if;
  return query
  select b.id, b.name::text, c.title::text, p.full_name::text,
         (select min(cs.starts_at) from public.class_sessions cs where cs.batch_id = b.id and cs.status = 'scheduled' and cs.ends_at > now()),
         b.kind::text
  from public.batch_students bs
  join public.academy_batches b on b.id = bs.batch_id and b.academy_id = p_academy and b.status <> 'archived'
  left join public.courses c on c.id = b.course_id
  left join public.profiles p on p.id = b.teacher_id
  where bs.student_id = auth.uid() and bs.status = 'active'
  order by b.name;
end $$;
revoke execute on function public.my_batches(uuid) from public, anon;
grant execute on function public.my_batches(uuid) to authenticated;
