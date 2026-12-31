-- Migration 67 for the Ilm Academy Platform: adding a student to a batch also enrols them in the batch's course, and a student can see their own batches and teacher.
-- Paste all of this into the Supabase SQL editor and run it. It is safe to run twice.

-- ===== 20261231000067_batch_add_enrols.sql =====
-- Migration 67: adding a student to a batch also enrols them in the batch's course, and a student can see their own batches.
-- Before this, "Add students" on a batch page only wrote the batch roster. The student was in the batch but not in the course,
-- so the course never appeared in their account. Now the two always go together, the same as place_student (migration 66).

-- ------------------------------------------------------------------ 1. add_batch_students enrols too
-- Same rules as before (needs the "classes" scope, active students of this academy only, not archived, capacity). New: when the
-- batch has a course, each student is enrolled in it first, with the rule that fills batches by itself switched off so the
-- student stays in the batch the academy chose. A student the academy removed from the course earlier is not put back in
-- silently: the whole add stops with a clear message, so nobody is half added.
create or replace function public.add_batch_students(p_batch uuid, p_students uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare b public.academy_batches%rowtype; v_ids uuid[]; v_new integer; v_active integer; v_bad integer; v_gone integer; v_sid uuid; v_enrol boolean;
begin
  select * into b from public.academy_batches where id = p_batch for update;
  if not found or not (public.is_super_admin() or public.has_scope(b.academy_id, 'classes')) then raise exception 'Batch not found' using errcode = 'P0002'; end if;
  if b.status = 'archived' then raise exception 'This batch is archived' using errcode = '55000'; end if;
  select coalesce(array_agg(distinct x), '{}') into v_ids from unnest(coalesce(p_students, '{}')) x;
  if cardinality(v_ids) = 0 then raise exception 'Choose at least one student' using errcode = '22023'; end if;
  if cardinality(v_ids) > 500 then raise exception 'Add up to 500 students at a time' using errcode = '22023'; end if;
  select count(*) into v_bad from unnest(v_ids) x
    where not exists (select 1 from public.memberships m where m.academy_id = b.academy_id and m.user_id = x and m.role = 'student' and m.status = 'active');
  if v_bad > 0 then raise exception 'Only active students of this academy can join a batch' using errcode = '22023'; end if;
  select count(*) into v_new from unnest(v_ids) x
    where not exists (select 1 from public.batch_students bs where bs.batch_id = p_batch and bs.student_id = x and bs.status = 'active');
  select count(*) into v_active from public.batch_students where batch_id = p_batch and status = 'active';
  if b.capacity is not null and v_active + v_new > b.capacity then
    raise exception 'This batch has room for % more students', greatest(b.capacity - v_active, 0) using errcode = '53400';
  end if;

  -- A batch without a course, or whose course has been deleted, has nothing to enrol anyone in.
  v_enrol := b.course_id is not null and exists (select 1 from public.courses c where c.id = b.course_id and c.deleted_at is null);
  if v_enrol then
    select count(*) into v_gone from public.enrollments e where e.course_id = b.course_id and e.user_id = any (v_ids) and e.status = 'removed';
    if v_gone > 0 then
      raise exception 'Someone you ticked was removed from this course earlier. Look at them under Students before adding them to a batch.' using errcode = '55000';
    end if;
    perform set_config('app.skip_auto_batch', '1', true);
    foreach v_sid in array v_ids loop
      perform public.enroll_user(b.course_id, v_sid);
    end loop;
    perform set_config('app.skip_auto_batch', '', true);
  end if;

  insert into public.batch_students (batch_id, student_id, academy_id) select p_batch, x, b.academy_id from unnest(v_ids) x
    on conflict (batch_id, student_id) do update set status = 'active', left_at = null, joined_at = case when public.batch_students.status = 'left' then now() else public.batch_students.joined_at end;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), b.academy_id, 'batch.students_added', 'batch', p_batch::text, jsonb_build_object('added', v_new, 'enrolled_in_course', v_enrol));
  return v_new;
end $$;
revoke execute on function public.add_batch_students(uuid, uuid[]) from public, anon;
grant execute on function public.add_batch_students(uuid, uuid[]) to authenticated;

-- ------------------------------------------------------------------ 2. a student's own batches
-- The batches the signed-in student is in, in one academy: the batch, its course, whose batch it is, and the next class. A
-- student cannot read the teacher's profile, so this is the one place they can see who teaches them. Archived batches and
-- batches the student has left are left out. Nobody else's students are ever returned.
create or replace function public.my_batches(p_academy uuid)
returns table (batch_id uuid, batch_name text, course_title text, teacher_name text, next_class timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.is_academy_student(p_academy) then return; end if;
  return query
  select b.id, b.name::text, c.title::text, p.full_name::text,
         (select min(cs.starts_at) from public.class_sessions cs where cs.batch_id = b.id and cs.status = 'scheduled' and cs.ends_at > now())
  from public.batch_students bs
  join public.academy_batches b on b.id = bs.batch_id and b.academy_id = p_academy and b.status <> 'archived'
  left join public.courses c on c.id = b.course_id
  left join public.profiles p on p.id = b.teacher_id
  where bs.student_id = auth.uid() and bs.status = 'active'
  order by b.name;
end $$;
revoke execute on function public.my_batches(uuid) from public, anon;
grant execute on function public.my_batches(uuid) to authenticated;
