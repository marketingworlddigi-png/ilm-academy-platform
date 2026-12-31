-- Migration 66 for the Ilm Academy Platform: the Students list shows each student's course, batch and teacher, and a student can be enrolled or moved to a batch from their own page.
-- Paste all of this into the Supabase SQL editor and run it. It is safe to run twice.

-- ===== 20261231000066_student_placements.sql =====
-- Migration 66: see, for every student, which course they are in, which batch, and whose batch that is - and change it.
-- A student's teacher is the teacher of their batch, so "assign a teacher" means "put the student in that teacher's batch".
-- Two functions, nothing else: one reads the placements, one enrols a student and/or puts them in (or moves them to) a batch.

-- ------------------------------------------------------------------ 1. who is where
-- One row per (student, course) the student is enrolled in, with the batch they sit in for that course (null when none).
-- It also returns a student who is in a batch whose course they are not enrolled in, and a batch that has no course,
-- so nothing a student is part of is hidden. Anyone who may open the Students list or the Classes pages may read it.
create or replace function public.academy_student_placements(p_academy uuid)
returns table (student_id uuid, course_id uuid, course_title text, batch_id uuid, batch_name text, teacher_id uuid, teacher_name text, enrolled boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'students') or public.has_scope(p_academy, 'classes')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
  with enr as (
    select e.user_id, e.course_id
    from public.enrollments e
    join public.courses c on c.id = e.course_id
    where c.academy_id = p_academy and c.deleted_at is null and e.status = 'active'
  ), bat as (
    select bs.student_id as sid, b.id as bid, b.name as bname, b.course_id as bcourse, b.teacher_id as bteacher
    from public.batch_students bs
    join public.academy_batches b on b.id = bs.batch_id
    where b.academy_id = p_academy and bs.status = 'active' and b.status <> 'archived'
  ), joined as (
    select coalesce(enr.user_id, bat.sid) as sid,
           coalesce(enr.course_id, bat.bcourse) as cid,
           bat.bid, bat.bname, bat.bteacher,
           (enr.user_id is not null) as is_enrolled
    from enr
    full join bat on bat.sid = enr.user_id and bat.bcourse = enr.course_id
  )
  select j.sid, j.cid, c.title::text, j.bid, j.bname::text, j.bteacher, p.full_name::text, j.is_enrolled
  from joined j
  left join public.courses c on c.id = j.cid
  left join public.profiles p on p.id = j.bteacher
  where exists (select 1 from public.memberships m where m.academy_id = p_academy and m.user_id = j.sid and m.role = 'student')
  order by c.title nulls last, j.bname nulls first;
end $$;
revoke execute on function public.academy_student_placements(uuid) from public, anon;
grant execute on function public.academy_student_placements(uuid) to authenticated;

-- ------------------------------------------------------------------ 2. enrol a student, and put them in a batch
-- With only a course: enrols the student (the batch rule from migration 50 may then place them in a batch that fills itself).
-- With a batch: enrols them in the batch's course if they are not in it yet, then puts them in that batch. If they were in
-- another batch of the same course, they leave it - so this also moves a student. Needs the "students" scope to enrol alone,
-- and the "classes" scope to use a batch. The enrolment itself keeps every check of enroll_user: seats, suspended, removed.
create or replace function public.place_student(p_academy uuid, p_student uuid, p_course uuid default null, p_batch uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.academy_batches%rowtype; v_course uuid := p_course; v_active integer; v_in boolean;
begin
  if p_batch is null then
    if not (public.is_super_admin() or public.has_scope(p_academy, 'students')) then raise exception 'Not allowed' using errcode = '42501'; end if;
    if p_course is null then raise exception 'Choose a course or a batch' using errcode = '22023'; end if;
  else
    if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  end if;
  if not exists (select 1 from public.memberships m where m.academy_id = p_academy and m.user_id = p_student and m.role = 'student' and m.status = 'active') then
    raise exception 'Only active students of this academy can be placed' using errcode = '22023';
  end if;

  if p_batch is not null then
    select * into b from public.academy_batches where id = p_batch and academy_id = p_academy for update;
    if not found then raise exception 'Batch not found' using errcode = 'P0002'; end if;
    if b.status = 'archived' then raise exception 'This batch is archived' using errcode = '55000'; end if;
    if b.course_id is not null then
      if v_course is null then v_course := b.course_id;
      elsif v_course <> b.course_id then raise exception 'That batch belongs to a different course' using errcode = '22023';
      end if;
    end if;
  end if;

  if v_course is not null then
    if not exists (select 1 from public.courses c where c.id = v_course and c.academy_id = p_academy and c.deleted_at is null) then
      raise exception 'Course not found' using errcode = 'P0002';
    end if;
    -- A batch chosen by hand wins over the rule that fills batches by itself.
    if p_batch is not null then perform set_config('app.skip_auto_batch', '1', true); end if;
    perform public.enroll_user(v_course, p_student);
    perform set_config('app.skip_auto_batch', '', true);
  end if;

  if p_batch is not null then
    select exists (select 1 from public.batch_students bs where bs.batch_id = p_batch and bs.student_id = p_student and bs.status = 'active') into v_in;
    if not v_in then
      select count(*) into v_active from public.batch_students bs where bs.batch_id = p_batch and bs.status = 'active';
      if b.capacity is not null and v_active >= b.capacity then raise exception 'This batch is full' using errcode = '53400'; end if;
      if b.course_id is not null then
        update public.batch_students bs set status = 'left', left_at = now()
        from public.academy_batches ob
        where ob.id = bs.batch_id and ob.academy_id = p_academy and ob.course_id = b.course_id
          and bs.student_id = p_student and bs.status = 'active' and bs.batch_id <> p_batch;
      end if;
      insert into public.batch_students (batch_id, student_id, academy_id) values (p_batch, p_student, p_academy)
        on conflict (batch_id, student_id) do update set status = 'active', left_at = null, joined_at = now();
    end if;
  end if;

  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'student.placed', 'academy', p_academy::text,
          jsonb_build_object('student', p_student, 'course', v_course, 'batch', p_batch));
end $$;
revoke execute on function public.place_student(uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.place_student(uuid, uuid, uuid, uuid) to authenticated;
