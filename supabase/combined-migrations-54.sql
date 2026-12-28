-- Migration 54 for the Ilm Academy Platform: brother or sister, kept by the academy. Run once in the Supabase SQL editor.
-- Run it only after migrations 1 to 53 are applied. It adds one optional column to each of two tables and replaces five functions
-- (the Students list, adding or importing a student, applying a waiting sign-up, and a new one that sets brother or sister on an
-- existing student). Nothing is deleted and no student's own profile changes.
-- Until it is run, the app keeps working as before: the trial form still asks "The learner is", but the Brothers and Sisters cards only
-- count what students entered on their own Account page, and the new Brother / Sister buttons on the Students page say to run this first.

-- ===== 20261224000054_student_gender.sql =====
-- Migration 54: brother or sister, kept per academy.
--
-- Until now the Brothers and Sisters cards on the Students page counted profiles.gender, which only the student could set
-- (on their own Account page) and which the website's trial form never asked for. So a student who came through the trial
-- form was in neither card. The academy now records it itself:
--   * memberships.gender            the academy's own note about this student (a student cannot change it)
--   * student_preregistrations.gender  carried until the student first signs in
-- The Students list shows coalesce(memberships.gender, profiles.gender): the academy's note wins, the student's own
-- profile value fills the gaps. Nothing is copied into or changed on profiles.

alter table public.memberships add column if not exists gender text check (gender is null or gender in ('male', 'female'));
alter table public.student_preregistrations add column if not exists gender text check (gender is null or gender in ('male', 'female'));

-- ------------------------------------------------------------------ 1. the Students list
create or replace function public.academy_students(p_academy uuid)
returns table (user_id uuid, full_name text, email text, gender text, country text, phone text, status public.membership_status,
               joined_at timestamptz, course_count integer, lessons_done integer, last_active timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'students')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select m.user_id, p.full_name, u.email::text, coalesce(m.gender, p.gender), p.country, m.phone, m.status, m.created_at,
    (select count(*)::integer from public.enrollments e join public.courses c on c.id = e.course_id
       where c.academy_id = p_academy and e.user_id = m.user_id and e.status = 'active'),
    (select count(*)::integer from public.lesson_progress lp join public.courses c on c.id = lp.course_id
       where c.academy_id = p_academy and lp.user_id = m.user_id and lp.completed_at is not null),
    (select max(lp.updated_at) from public.lesson_progress lp join public.courses c on c.id = lp.course_id
       where c.academy_id = p_academy and lp.user_id = m.user_id)
  from public.memberships m
  left join public.profiles p on p.id = m.user_id
  left join auth.users u on u.id = m.user_id
  where m.academy_id = p_academy and m.role = 'student'
  order by m.created_at desc;
end $$;

-- ------------------------------------------------------------------ 2. set or clear it on an existing student
-- p_gender is 'male', 'female', or empty / null to clear it. Same permission as suspending a student.
create function public.set_student_gender(p_academy uuid, p_user uuid, p_gender text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_g text := nullif(lower(trim(coalesce(p_gender, ''))), '');
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'students')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v_g is not null and v_g not in ('male', 'female') then raise exception 'Choose brother or sister' using errcode = '22023'; end if;
  update public.memberships set gender = v_g where academy_id = p_academy and user_id = p_user and role = 'student';
  if not found then raise exception 'Student not found' using errcode = 'P0002'; end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'student.gender_set', 'academy', p_academy::text, jsonb_build_object('user_id', p_user, 'gender', v_g));
end $$;
revoke execute on function public.set_student_gender(uuid, uuid, text) from public, anon;
grant execute on function public.set_student_gender(uuid, uuid, text) to authenticated;

-- ------------------------------------------------------------------ 3. adding a student can carry it
-- A new last argument changes the signature, so the old one is dropped first (two versions would make a call ambiguous).
-- The body is migration 50's, plus the gender: a value given now replaces the old one, an empty value keeps it.
drop function if exists public.apply_student_import(uuid, uuid, text, uuid, uuid);
create function public.apply_student_import(p_academy uuid, p_user uuid, p_phone text, p_course uuid, p_batch uuid, p_gender text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.academy_batches%rowtype; v_active integer; v_in boolean;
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
      insert into public.batch_students (batch_id, student_id, academy_id) values (p_batch, p_user, p_academy)
        on conflict (batch_id, student_id) do update set status = 'active', left_at = null, joined_at = now();
    end if;
  end if;
end $$;
revoke all on function public.apply_student_import(uuid, uuid, text, uuid, uuid, text) from public, anon, authenticated;

-- Rows are {"name","email","phone","gender"}; gender is optional ("male", "female" or empty). Migration 36's body, plus the gender.
create or replace function public.import_students(p_academy uuid, p_rows jsonb, p_course uuid default null, p_batch uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb; v_i integer := 0; v_n integer; v_email text; v_name text; v_phone text; v_gender text; v_uid uuid; v_confirmed boolean; v_found boolean;
  v_seen text[] := '{}'; v_joined integer := 0; v_waiting integer := 0; v_problems jsonb := '[]'::jsonb; v_bad integer := 0; v_why text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'students')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'The list of students could not be read' using errcode = '22023'; end if;
  v_n := jsonb_array_length(p_rows);
  if v_n = 0 then raise exception 'The file has no students in it' using errcode = '22023'; end if;
  if v_n > 500 then raise exception 'Import up to 500 students at a time' using errcode = '22023'; end if;
  if not (exists (select 1 from public.academies a where a.id = p_academy and a.status = 'active' and a.deleted_at is null) and public.academy_is_live(p_academy)) then
    raise exception 'This academy is not taking new students right now' using errcode = '55000';
  end if;
  if p_course is not null and not exists (select 1 from public.courses c where c.id = p_course and c.academy_id = p_academy and c.deleted_at is null and c.status <> 'archived') then
    raise exception 'Choose one of this academy''s courses' using errcode = '22023';
  end if;
  if p_batch is not null then
    if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then
      raise exception 'You need the classes permission to put students into a batch' using errcode = '42501';
    end if;
    if not exists (select 1 from public.academy_batches b where b.id = p_batch and b.academy_id = p_academy and b.status <> 'archived') then
      raise exception 'Choose one of this academy''s batches' using errcode = '22023';
    end if;
  end if;

  for v_row in select value from jsonb_array_elements(p_rows) loop
    v_i := v_i + 1;
    v_why := null;
    if jsonb_typeof(v_row) <> 'object' then
      v_why := 'This line could not be read';
    else
      v_email := lower(trim(coalesce(v_row ->> 'email', '')));
      v_name := nullif(trim(coalesce(v_row ->> 'name', '')), '');
      v_phone := nullif(trim(coalesce(v_row ->> 'phone', '')), '');
      v_gender := nullif(lower(trim(coalesce(v_row ->> 'gender', ''))), '');
      if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then v_why := 'The email address is not valid';
      elsif v_email = any (v_seen) then v_why := 'This email is listed more than once';
      elsif v_name is not null and char_length(v_name) not between 2 and 120 then v_why := 'The name must be 2 to 120 characters';
      elsif v_phone is not null and v_phone !~ '^\+?[0-9 ()-]{7,20}$' then v_why := 'The phone number is not valid';
      elsif v_gender is not null and v_gender not in ('male', 'female') then v_why := 'The gender must be male or female';
      end if;
    end if;

    if v_why is null then
      v_seen := v_seen || v_email;
      select u.id, u.email_confirmed_at is not null into v_uid, v_confirmed from auth.users u where u.email = v_email limit 1;
      v_found := found;
      if v_found and v_confirmed then
        begin
          perform public.apply_student_import(p_academy, v_uid, v_phone, p_course, p_batch, v_gender);
          v_joined := v_joined + 1;
        exception when sqlstate '42501' or sqlstate '55000' or sqlstate '53400' or sqlstate '22023' or sqlstate 'P0002' then
          v_why := sqlerrm;
        end;
      else
        insert into public.student_preregistrations as sp (academy_id, email, full_name, phone, course_id, batch_id, gender, created_by)
        values (p_academy, v_email, v_name, v_phone, p_course, p_batch, v_gender, auth.uid())
        on conflict (academy_id, email) where status = 'pending'
        do update set full_name = coalesce(excluded.full_name, sp.full_name), phone = coalesce(excluded.phone, sp.phone),
                      gender = coalesce(excluded.gender, sp.gender),
                      course_id = excluded.course_id, batch_id = excluded.batch_id, created_by = excluded.created_by;
        v_waiting := v_waiting + 1;
      end if;
    end if;

    if v_why is not null then
      v_bad := v_bad + 1;
      if jsonb_array_length(v_problems) < 100 then
        v_problems := v_problems || jsonb_build_array(jsonb_build_object('row', v_i, 'email', left(coalesce(v_row ->> 'email', ''), 80), 'reason', v_why));
      end if;
    end if;
  end loop;

  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'students.imported', 'academy', p_academy::text,
          jsonb_build_object('rows', v_n, 'joined', v_joined, 'waiting', v_waiting, 'skipped', v_bad, 'course_id', p_course, 'batch_id', p_batch));
  return jsonb_build_object('rows', v_n, 'joined', v_joined, 'waiting', v_waiting, 'skipped', v_bad, 'problems', v_problems);
end $$;

-- Called when a student signs in: anything waiting for their confirmed email address is applied (now with the gender it carried).
create or replace function public.claim_student_preregistrations() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_email text; v_ok boolean; p public.student_preregistrations%rowtype; v_n integer := 0;
begin
  if auth.uid() is null then return 0; end if;
  select lower(u.email), u.email_confirmed_at is not null into v_email, v_ok from auth.users u where u.id = auth.uid();
  if v_email is null or not coalesce(v_ok, false) then return 0; end if;
  for p in select * from public.student_preregistrations where email = v_email and status = 'pending' order by created_at for update skip locked loop
    if public.academy_is_live(p.academy_id) and exists (select 1 from public.academies a where a.id = p.academy_id and a.status = 'active' and a.deleted_at is null) then
      begin
        perform public.apply_student_import(p.academy_id, auth.uid(), p.phone, p.course_id, p.batch_id, p.gender);
        update public.student_preregistrations set status = 'claimed', claimed_by = auth.uid(), claimed_at = now() where id = p.id;
        v_n := v_n + 1;
      exception when sqlstate '42501' or sqlstate '55000' or sqlstate '53400' or sqlstate '22023' or sqlstate 'P0002' then
        null;   -- suspended, course or batch full, course gone: it stays waiting and the academy can sort it out
      end;
    end if;
  end loop;
  return v_n;
end $$;
