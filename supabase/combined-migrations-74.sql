-- Migration 74 for the Ilm Academy Platform: one student, one class at a time (clashes are refused, existing ones are listed), and four helper functions closed.
-- Paste all of this into the Supabase SQL editor and run it. It is safe to run twice.

-- ===== 20270103000074_student_one_class_at_a_time.sql =====
-- Migration 74: one student, one class at a time; and four small lookup functions closed to the outside.
-- Migration 73 stopped a teacher being given two classes at the same hour. The same can happen to a student: put in a one-to-one class and
-- a group batch that meet at 5:00 pm, they would show up twice on their own timetable and could only be in one. From here the database
-- refuses it, whichever screen the change comes from:
--   * adding students to a batch (add_batch_students): all or nothing, the students who clash are named,
--   * placing a student in a batch (place_student) and setting up a one-to-one class (setup_one_to_one): both end in the same check,
--   * a student arriving by the import or by the rule that fills open batches: the batch that would clash is skipped (auto_assign_batch),
--   * adding or moving a single class (save_session) or laying out a weekly timetable (schedule_sessions): refused if a student of the
--     batch is already in another class then, all or nothing,
--   * bringing a batch back from the archive: refused if its coming classes clash with a student's other classes.
-- Two classes clash when they share a student and their times overlap. One class ending at 5:30 and the next starting at 5:30 do not.
-- Only the same academy is looked at, so no other academy's batch name can ever appear in a message.
-- Cancelled classes, archived batches and students who have left a batch are ignored.
-- Clashes that already exist are left alone (nothing is deleted or moved); academy_student_clashes lists them so the office can fix them.
-- The second part closes four helper functions (the name shown on a question, the two storage sizes, the access check) to everyone
-- except the database functions that use them. Nothing on the site calls them directly.
-- Safe to run twice.

-- ---------------------------------------------------------------------------------------------- 1. who clashes
-- One row per (student, class of this batch, class of another batch) that overlap in time.
--   p_students  the students to look at; null means every active student of the batch
--   p_start/p_end  a single time range to test (a class that is about to be saved); null means the batch's own coming classes
-- The batch's archived state is not looked at here (so a batch can be checked just before it leaves the archive); the callers decide.
create or replace function public.student_clashes(p_batch uuid, p_students uuid[] default null, p_start timestamptz default null, p_end timestamptz default null)
returns table (student_id uuid, own_start timestamptz, own_end timestamptz, other_id uuid, other_name text, other_start timestamptz, other_end timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare b public.academy_batches%rowtype; v_who uuid[];
begin
  select * into b from public.academy_batches x where x.id = p_batch;
  if not found then return; end if;
  if p_students is not null then
    v_who := p_students;
  else
    select coalesce(array_agg(bs.student_id), '{}') into v_who from public.batch_students bs where bs.batch_id = p_batch and bs.status = 'active';
  end if;
  if cardinality(v_who) = 0 then return; end if;
  return query
  with own as (
    select p_start as s, p_end as e where p_start is not null and p_end is not null
    union all
    select cs.starts_at, cs.ends_at from public.class_sessions cs
    where p_start is null and cs.batch_id = p_batch and cs.status = 'scheduled' and cs.ends_at > now()
  )
  select bs.student_id, o.s, o.e, ob.id, ob.name::text, x.starts_at, x.ends_at
  from unnest(v_who) w(sid)
  join public.batch_students bs on bs.student_id = w.sid and bs.status = 'active' and bs.batch_id <> p_batch and bs.academy_id = b.academy_id
  join public.academy_batches ob on ob.id = bs.batch_id and ob.status <> 'archived'
  join public.class_sessions x on x.batch_id = ob.id and x.status <> 'cancelled'
  join own o on x.starts_at < o.e and x.ends_at > o.s
  order by o.s, bs.student_id;
end $$;
revoke all on function public.student_clashes(uuid, uuid[], timestamptz, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------- 2. the sentence
-- Returns a sentence describing the first clash, naming up to three students, or null when nobody clashes. Pakistan time, like the class forms.
--   p_mode 'join'     the students are about to join this batch
--          'session'  a class is about to be saved on this batch
--          'restore'  this batch is about to come back from the archive
create or replace function public.student_clash_text(p_batch uuid, p_students uuid[], p_start timestamptz, p_end timestamptz, p_mode text)
returns text
language plpgsql stable security definer set search_path = '' as $$
declare r record; v_names text[]; v_n integer; v_who text; v_batch text; v_day text; v_from text; v_to text;
begin
  select * into r from public.student_clashes(p_batch, p_students, p_start, p_end) order by own_start, student_id limit 1;
  if not found then return null; end if;
  select array_agg(z.nm order by z.nm), count(*)::integer into v_names, v_n from (
    select coalesce(nullif(trim(pr.full_name), ''), 'A student') as nm
    from (select distinct c.student_id from public.student_clashes(p_batch, p_students, p_start, p_end) c) d
    left join public.profiles pr on pr.id = d.student_id
  ) z;
  v_who := case
    when v_n = 1 then v_names[1]
    when v_n = 2 then v_names[1] || ' and ' || v_names[2]
    when v_n = 3 then v_names[1] || ', ' || v_names[2] || ' and ' || v_names[3]
    else v_names[1] || ', ' || v_names[2] || ' and ' || (v_n - 2)::text || ' more students' end;
  select b.name into v_batch from public.academy_batches b where b.id = p_batch;
  if p_mode = 'session' then
    v_day := to_char(r.other_start at time zone 'Asia/Karachi', 'FMDay FMDD FMMonth');
    v_from := to_char(r.other_start at time zone 'Asia/Karachi', 'FMHH12:MI am');
    v_to := to_char(r.other_end at time zone 'Asia/Karachi', 'FMHH12:MI am');
    return format('%s %s already in "%s" on %s from %s to %s. A student cannot be in two classes at the same time. Choose another time, or take them out of one of the batches first.',
      v_who, case when v_n = 1 then 'is' else 'are' end, r.other_name, v_day, v_from, v_to);
  end if;
  v_day := to_char(r.own_start at time zone 'Asia/Karachi', 'FMDay FMDD FMMonth');
  v_from := to_char(r.own_start at time zone 'Asia/Karachi', 'FMHH12:MI am');
  v_to := to_char(r.own_end at time zone 'Asia/Karachi', 'FMHH12:MI am');
  if p_mode = 'restore' then
    return format('This batch cannot be brought back. Its class on %s from %s to %s is at the same time as "%s" for %s. A student cannot be in two classes at the same time.',
      v_day, v_from, v_to, r.other_name, v_who);
  end if;
  return format('%s cannot join "%s": its class on %s from %s to %s is at the same time as "%s". A student cannot be in two classes at the same time.',
    v_who, v_batch, v_day, v_from, v_to, r.other_name);
end $$;
revoke all on function public.student_clash_text(uuid, uuid[], timestamptz, timestamptz, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------- 3. a class goes on the timetable or moves
-- Lock order: the batch row first, then one lock per academy for student timetables. add_batch_students holds the batch row while it works,
-- so taking the batch row first here keeps the two from waiting on each other. This trigger is named to run before the teacher one
-- (class_sessions_one_teacher), so the student lock is always taken before the teacher lock.
create or replace function public.class_sessions_one_student() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_academy uuid; v_text text;
begin
  if new.status = 'cancelled' then return new; end if;
  -- Editing a note or link, or marking a class held, does not change where it sits: leave it alone.
  if tg_op = 'UPDATE' and new.batch_id = old.batch_id and new.starts_at = old.starts_at and new.ends_at = old.ends_at and old.status <> 'cancelled' then
    return new;
  end if;
  select b.academy_id into v_academy from public.academy_batches b where b.id = new.batch_id and b.status <> 'archived' for key share;
  if v_academy is null then return new; end if;
  if not exists (select 1 from public.batch_students bs where bs.batch_id = new.batch_id and bs.status = 'active') then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('student-time:' || v_academy::text, 0));
  v_text := public.student_clash_text(new.batch_id, null, new.starts_at, new.ends_at, 'session');
  if v_text is not null then raise exception '%', v_text using errcode = '23P01'; end if;
  return new;
end $$;
revoke all on function public.class_sessions_one_student() from public, anon, authenticated;
drop trigger if exists class_sessions_one_student on public.class_sessions;
create trigger class_sessions_one_student before insert or update on public.class_sessions
  for each row execute function public.class_sessions_one_student();

-- ---------------------------------------------------------------------------------------------- 4. a student joins a batch
-- Fires when a row becomes active: a new row, or a student coming back into a batch they had left. A student who is already active in the
-- batch (ticked again in "Add students") is not checked again.
create or replace function public.batch_students_one_class() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_academy uuid; v_text text;
begin
  if new.status <> 'active' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'active' then return new; end if;
  -- An insert that is really "already a member" (the upsert then only refreshes the row) changes nothing.
  if tg_op = 'INSERT' and exists (
    select 1 from public.batch_students bs where bs.batch_id = new.batch_id and bs.student_id = new.student_id and bs.status = 'active'
  ) then return new; end if;
  select b.academy_id into v_academy from public.academy_batches b where b.id = new.batch_id and b.status <> 'archived' for key share;
  if v_academy is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('student-time:' || v_academy::text, 0));
  v_text := public.student_clash_text(new.batch_id, array[new.student_id], null, null, 'join');
  if v_text is not null then raise exception '%', v_text using errcode = '23P01'; end if;
  return new;
end $$;
revoke all on function public.batch_students_one_class() from public, anon, authenticated;
drop trigger if exists batch_students_one_class on public.batch_students;
create trigger batch_students_one_class before insert or update on public.batch_students
  for each row execute function public.batch_students_one_class();

-- ---------------------------------------------------------------------------------------------- 5. a batch comes back from the archive
-- Named to run before academy_batches_one_teacher, so the student lock is taken before the teacher lock here as well.
create or replace function public.academy_batches_free_students() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_text text;
begin
  if not (old.status = 'archived' and new.status <> 'archived') then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('student-time:' || new.academy_id::text, 0));
  v_text := public.student_clash_text(new.id, null, null, null, 'restore');
  if v_text is not null then raise exception '%', v_text using errcode = '23P01'; end if;
  return new;
end $$;
revoke all on function public.academy_batches_free_students() from public, anon, authenticated;
drop trigger if exists academy_batches_free_students on public.academy_batches;
create trigger academy_batches_free_students before update on public.academy_batches
  for each row execute function public.academy_batches_free_students();

-- ---------------------------------------------------------------------------------------------- 6. "Add students": name the clash before anyone is enrolled
-- Same as migration 67, plus: before anything is written, the students who are not yet in the batch are checked against their other
-- batches. If any would be in two classes at once the whole add stops and names them, so nobody is half added.
create or replace function public.add_batch_students(p_batch uuid, p_students uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare b public.academy_batches%rowtype; v_ids uuid[]; v_fresh uuid[]; v_new integer; v_active integer; v_bad integer; v_gone integer; v_sid uuid; v_enrol boolean; v_text text;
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
  select coalesce(array_agg(x), '{}') into v_fresh from unnest(v_ids) x
    where not exists (select 1 from public.batch_students bs where bs.batch_id = p_batch and bs.student_id = x and bs.status = 'active');
  v_new := cardinality(v_fresh);
  select count(*) into v_active from public.batch_students where batch_id = p_batch and status = 'active';
  if b.capacity is not null and v_active + v_new > b.capacity then
    raise exception 'This batch has room for % more students', greatest(b.capacity - v_active, 0) using errcode = '53400';
  end if;

  -- A student cannot be in two classes at once: check the new ones now, under the academy's student-timetable lock.
  if v_new > 0 then
    perform pg_advisory_xact_lock(hashtextextended('student-time:' || b.academy_id::text, 0));
    v_text := public.student_clash_text(p_batch, v_fresh, null, null, 'join');
    if v_text is not null then raise exception '%', v_text using errcode = '23P01'; end if;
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

-- ---------------------------------------------------------------------------------------------- 7. the rule that fills open batches
-- Same as migration 50, plus: a batch whose classes would clash with the student's other classes is skipped, and the next open batch is tried.
create or replace function public.auto_assign_batch(p_course uuid, p_user uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare b public.academy_batches%rowtype; v_active integer;
begin
  -- The person adding the student chose a batch themself: that choice wins.
  if coalesce(current_setting('app.skip_auto_batch', true), '') = '1' then return null; end if;
  -- Already in a batch of this course: leave it as it is.
  if exists (
    select 1 from public.batch_students bs join public.academy_batches x on x.id = bs.batch_id
    where bs.student_id = p_user and bs.status = 'active' and x.course_id = p_course and x.status <> 'archived'
  ) then return null; end if;
  -- Oldest batch first. The row lock makes two students arriving together take turns, so a batch cannot go over its limit.
  for b in
    select * from public.academy_batches
    where course_id = p_course and auto_fill and status in ('open', 'running')
    order by created_at, id for update
  loop
    if not exists (select 1 from public.memberships m where m.academy_id = b.academy_id and m.user_id = p_user and m.role = 'student' and m.status = 'active') then
      return null;
    end if;
    -- This batch meets when the student is already in another class: try the next one.
    if public.student_clash_text(b.id, array[p_user], null, null, 'join') is not null then continue; end if;
    select count(*) into v_active from public.batch_students where batch_id = b.id and status = 'active';
    if b.capacity is null or v_active < b.capacity then
      insert into public.batch_students (batch_id, student_id, academy_id) values (b.id, p_user, b.academy_id)
        on conflict (batch_id, student_id) do update set status = 'active', left_at = null, joined_at = now();
      return b.id;
    end if;
  end loop;
  return null;
exception when others then
  return null;   -- enrolling the student matters more than finding them a batch
end $$;
revoke all on function public.auto_assign_batch(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------- 7b. the student import and the waiting list
-- Same as migration 54, plus: a student whose other classes clash with the chosen batch is refused with SQLSTATE 55000. The import already
-- turns 55000 into "skipped, with the reason" for that one line (so one busy student never stops the other 499), and the sign-in step that
-- applies a waiting student's place already leaves the place waiting on 55000 (so a clash can never get in the way of signing in).
create or replace function public.apply_student_import(p_academy uuid, p_user uuid, p_phone text, p_course uuid, p_batch uuid, p_gender text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.academy_batches%rowtype; v_active integer; v_in boolean; v_text text;
begin
  if exists (select 1 from public.memberships where academy_id = p_academy and user_id = p_user and role = 'student' and status in ('suspended', 'removed')) then
    raise exception 'This person is suspended or removed from the academy' using errcode = '42501';
  end if;
  insert into public.memberships (academy_id, user_id, role, status, phone, gender) values (p_academy, p_user, 'student', 'active', p_phone, p_gender)
    on conflict (academy_id, user_id, role) do update set phone = coalesce(excluded.phone, public.memberships.phone),
                                                          gender = coalesce(excluded.gender, public.memberships.gender);
  if p_course is not null then
    if p_batch is not null then perform set_config('app.skip_auto_batch', '1', true); end if;
    perform public.enroll_user(p_course, p_user);
    perform set_config('app.skip_auto_batch', '', true);
  end if;
  if p_batch is not null then
    select * into b from public.academy_batches where id = p_batch and academy_id = p_academy;
    if not found or b.status = 'archived' then raise exception 'That batch is not available' using errcode = '22023'; end if;
    select exists (select 1 from public.batch_students where batch_id = p_batch and student_id = p_user and status = 'active') into v_in;
    if not v_in then
      select count(*) into v_active from public.batch_students where batch_id = p_batch and status = 'active';
      if b.capacity is not null and v_active >= b.capacity then raise exception 'That batch is full' using errcode = '53400'; end if;
      v_text := public.student_clash_text(p_batch, array[p_user], null, null, 'join');
      if v_text is not null then raise exception '%', v_text using errcode = '55000'; end if;
      insert into public.batch_students (batch_id, student_id, academy_id) values (p_batch, p_user, p_academy)
        on conflict (batch_id, student_id) do update set status = 'active', left_at = null, joined_at = now();
    end if;
  end if;
end $$;
revoke all on function public.apply_student_import(uuid, uuid, text, uuid, uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------- 8. clashes that already exist
-- One row per student and pair of batches whose classes overlap, counting only classes still to come and not cancelled.
create or replace function public.academy_student_clashes(p_academy uuid)
returns table (student_id uuid, student_name text, batch_a uuid, batch_a_name text, batch_b uuid, batch_b_name text, clashes integer, first_at timestamptz, first_end timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  with mine as (
    select s.id, s.batch_id, s.starts_at, s.ends_at, bs.student_id as sid, b.name as bname
    from public.batch_students bs
    join public.academy_batches b on b.id = bs.batch_id and b.academy_id = p_academy and b.status <> 'archived'
    join public.class_sessions s on s.batch_id = b.id and s.status = 'scheduled' and s.ends_at > now()
    where bs.academy_id = p_academy and bs.status = 'active'
  )
  select a.sid, coalesce(nullif(trim(p.full_name), ''), 'Student')::text, a.batch_id, a.bname::text, o.batch_id, o.bname::text,
         count(*)::integer, min(greatest(a.starts_at, o.starts_at)), min(least(a.ends_at, o.ends_at))
  from mine a
  join mine o on o.sid = a.sid and a.batch_id < o.batch_id and a.starts_at < o.ends_at and a.ends_at > o.starts_at
  left join public.profiles p on p.id = a.sid
  group by a.sid, p.full_name, a.batch_id, a.bname, o.batch_id, o.bname
  order by min(greatest(a.starts_at, o.starts_at)), a.bname
  limit 50;
end $$;
revoke execute on function public.academy_student_clashes(uuid) from public, anon;
grant execute on function public.academy_student_clashes(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------- 9. four helpers closed to the outside
-- New functions on the real project are open to the signed-out and signed-in roles by default, and "revoke ... from public" alone does not
-- close that. These four are only ever called by other database functions (which run with their owner's rights), so they are closed to
-- everyone else. Nothing is lost: the site never calls them directly.
revoke all on function public.qa_author_name(uuid) from public, anon, authenticated;
revoke all on function public.academy_storage_limit_bytes(uuid) from public, anon, authenticated;
revoke all on function public.academy_storage_used_bytes(uuid) from public, anon, authenticated;
revoke all on function public.has_entitlement(uuid, public.entitlement_scope, uuid) from public, anon, authenticated;
