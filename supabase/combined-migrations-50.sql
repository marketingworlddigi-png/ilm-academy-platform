-- Migration 50 for the Ilm Academy Platform: a batch can fill itself with the new students of its course. Run once in the Supabase SQL editor
-- Run it only after migrations 1 to 49 are applied. Nothing is deleted and nobody is moved. It adds one switch to batches, the rule that uses it,
-- and a small change to the function that adds students from a list so that a batch you choose by hand always wins.
-- The editor runs the whole paste as one request, so a failure should leave nothing half-applied. Until it is run, the app keeps working: the batch form just does not show the switch.

-- ===== 20261221000050_batch_auto_fill.sql =====
-- Migration 50: a batch can fill itself.
-- Until now every student was put into a batch by hand. A batch can now be marked "fill automatically": each new student of its course
-- joins it until it is full, then the next automatic batch of the same course takes over. Nothing changes for batches that are not marked,
-- and nobody who is already enrolled is moved.
--
-- Part 1  academy_batches.auto_fill: the switch.
-- Part 2  auto_assign_batch(course, student): finds the oldest open or running automatic batch of the course that has room and adds the
--         student. It never fails: a student is enrolled even when no batch has room, and an error here is swallowed rather than undoing
--         the enrolment. A student who is already in a batch of that course is left alone.
-- Part 3  enroll_user() calls it after a new or a returning enrolment, so every way of enrolling (free enrolment, an approved application,
--         the Add a student form, an import) is covered by the one rule.
-- Part 4  apply_student_import(): when the person adding students picks a batch themself, the automatic rule steps aside for that call.
-- Part 5  save_batch() takes the switch. It needs a course, and a finished or archived batch is switched off.
--
-- The SQL editor runs the whole paste as one request. Run it only after migrations 1 to 49 are applied.

-- ------------------------------------------------------------------ 1. the switch
alter table public.academy_batches add column if not exists auto_fill boolean not null default false;
create index if not exists academy_batches_auto_fill_idx on public.academy_batches (course_id, created_at)
  where auto_fill and status in ('open', 'running');

-- ------------------------------------------------------------------ 2. the rule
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

-- ------------------------------------------------------------------ 3. enroll_user calls it
create or replace function public.enroll_user(p_course uuid, p_user uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.enrollments%rowtype; c public.courses%rowtype; v_seats integer; v_had boolean;
begin
  select * into c from public.courses where id = p_course and deleted_at is null;
  if not found then raise exception 'Course not found' using errcode = 'P0002'; end if;
  select * into e from public.enrollments where course_id = p_course and user_id = p_user for update;
  v_had := found;   -- the seat count below would reset FOUND
  if v_had and e.status = 'active' then return e.id; end if;
  if v_had and e.status = 'removed' then raise exception 'You cannot enroll in this course. Contact the academy.' using errcode = '42501'; end if;
  if c.seats is not null then
    select count(*) into v_seats from public.enrollments where course_id = p_course and status = 'active';
    if v_seats >= c.seats then raise exception 'This course is full' using errcode = '55000'; end if;
  end if;
  if exists (select 1 from public.memberships m where m.academy_id = c.academy_id and m.user_id = p_user and m.role = 'student' and m.status in ('suspended', 'removed')) then
    raise exception 'You cannot enroll in this course. Contact the academy.' using errcode = '42501';
  end if;
  if v_had then
    update public.enrollments set status = 'active' where id = e.id;
    perform public.auto_assign_batch(p_course, p_user);
    return e.id;
  end if;
  insert into public.enrollments (course_id, user_id) values (p_course, p_user) returning id into e.id;
  perform public.auto_assign_batch(p_course, p_user);
  return e.id;
end $$;
revoke all on function public.enroll_user(uuid, uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ 4. a batch chosen by hand wins
create or replace function public.apply_student_import(p_academy uuid, p_user uuid, p_phone text, p_course uuid, p_batch uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.academy_batches%rowtype; v_active integer; v_in boolean;
begin
  if exists (select 1 from public.memberships where academy_id = p_academy and user_id = p_user and role = 'student' and status in ('suspended', 'removed')) then
    raise exception 'This person is suspended or removed from the academy' using errcode = '42501';
  end if;
  insert into public.memberships (academy_id, user_id, role, status, phone) values (p_academy, p_user, 'student', 'active', p_phone)
    on conflict (academy_id, user_id, role) do update set phone = coalesce(excluded.phone, public.memberships.phone);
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
      insert into public.batch_students (batch_id, student_id, academy_id) values (p_batch, p_user, p_academy)
        on conflict (batch_id, student_id) do update set status = 'active', left_at = null, joined_at = now();
    end if;
  end if;
end $$;
revoke all on function public.apply_student_import(uuid, uuid, text, uuid, uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ 5. save_batch takes the switch
-- A new last argument changes the function's signature, so the old one is dropped first (two versions would make a call ambiguous).
drop function if exists public.save_batch(uuid, uuid, text, uuid, uuid, text, date, date, integer, text, text);
create function public.save_batch(
  p_academy uuid, p_id uuid default null, p_name text default null, p_course uuid default null, p_teacher uuid default null,
  p_join_url text default null, p_starts_on date default null, p_ends_on date default null, p_capacity integer default null,
  p_description text default null, p_status text default 'open', p_auto_fill boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id; v_name text := nullif(trim(coalesce(p_name, '')), ''); v_url text := nullif(trim(coalesce(p_join_url, '')), '');
  v_desc text := nullif(trim(coalesce(p_description, '')), ''); v_old public.academy_batches%rowtype; v_active integer;
  v_auto boolean := coalesce(p_auto_fill, false);
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v_id is not null then
    select * into v_old from public.academy_batches where id = v_id and academy_id = p_academy for update;
    if not found then raise exception 'Batch not found' using errcode = 'P0002'; end if;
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
  if v_id is not null and p_capacity is not null then
    select count(*) into v_active from public.batch_students where batch_id = v_id and status = 'active';
    if p_capacity < v_active then raise exception 'This batch already has % students. Raise the limit or remove some first.', v_active using errcode = '22023'; end if;
  end if;
  if exists (select 1 from public.academy_batches where academy_id = p_academy and lower(name) = lower(v_name) and status <> 'archived'
             and p_status <> 'archived' and id is distinct from v_id) then
    raise exception 'You already have a batch called "%". Choose another name.', v_name using errcode = '23505';
  end if;

  if v_id is null then
    insert into public.academy_batches (academy_id, course_id, name, description, teacher_id, join_url, starts_on, ends_on, capacity, status, auto_fill, created_by)
    values (p_academy, p_course, v_name, v_desc, p_teacher, v_url, p_starts_on, p_ends_on, p_capacity, p_status, v_auto, auth.uid()) returning id into v_id;
  else
    update public.academy_batches set course_id = p_course, name = v_name, description = v_desc, teacher_id = p_teacher, join_url = v_url,
      starts_on = p_starts_on, ends_on = p_ends_on, capacity = p_capacity, status = p_status, auto_fill = v_auto where id = v_id;
  end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, case when p_id is null then 'batch.created' else 'batch.updated' end, 'batch', v_id::text,
          jsonb_build_object('name', v_name, 'status', p_status, 'auto_fill', v_auto));
  return v_id;
end $$;
revoke execute on function public.save_batch(uuid, uuid, text, uuid, uuid, text, date, date, integer, text, text, boolean) from public, anon;
grant execute on function public.save_batch(uuid, uuid, text, uuid, uuid, text, date, date, integer, text, text, boolean) to authenticated;
