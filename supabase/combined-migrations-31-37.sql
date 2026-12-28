-- Combined migrations 31 to 37 for the Ilm Academy Platform, in order. Run once in the Supabase SQL editor (project: education-platform).
-- Run it only after migrations 1 to 30 are applied. Migration 36 needs 31 to 35 and 37 needs 35, so the order below must not change.
-- The editor runs the whole paste as one request, so a failure should leave nothing half-applied; run the check query in docs/DATABASE_MIGRATIONS.md afterwards.

-- ===== 20261119000031_staff_scopes.sql =====
-- Migration 31: staff scopes. An academy owner can give a helper limited access (an accountant who sees fees, an assistant who
-- runs admissions and attendance) without handing over the whole academy.
--
-- A staff member is still a membership with role 'academy_admin'. What changes:
--   * memberships.scopes is null for a full administrator (exactly as before) or a short list of the areas a limited helper may use.
--   * is_academy_staff() now means "owner or FULL administrator". A limited helper no longer passes every existing check, so they
--     cannot reach billing, branding, courses or anything built before this migration. Safe by default.
--   * has_scope(academy, scope) is the check the newer areas use: owner, a full administrator, or a helper holding that scope.
-- Additive: two columns, one helper function, two functions replaced in place. Existing administrators keep scopes = null.

alter table public.memberships add column scopes text[]
  check (scopes is null or (cardinality(scopes) > 0 and scopes <@ array['students', 'admissions', 'classes', 'fees', 'announcements']::text[]));
alter table public.memberships add column staff_title text check (staff_title is null or char_length(staff_title) between 2 and 40);

create or replace function public.is_academy_staff(p_academy uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.academy_id = p_academy and m.user_id = auth.uid() and m.status = 'active'
      and (m.role = 'academy_owner' or (m.role = 'academy_admin' and m.scopes is null))
  );
$$;

create or replace function public.is_academy_teacher(p_academy uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_academy_staff(p_academy) or public.has_academy_role(p_academy, array['instructor']::public.membership_role[]);
$$;

-- True for the owner, a full administrator, and a limited helper who holds p_scope. Super admins are checked by the caller.
create function public.has_scope(p_academy uuid, p_scope text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.academy_id = p_academy and m.user_id = auth.uid() and m.status = 'active'
      and (m.role = 'academy_owner' or (m.role = 'academy_admin' and (m.scopes is null or p_scope = any (m.scopes))))
  );
$$;
revoke all on function public.has_scope(uuid, text) from public;
grant execute on function public.has_scope(uuid, text) to anon, authenticated;

-- The signed-in person's own access in one academy, for the dashboard: null scopes mean everything.
create function public.my_academy_access(p_academy uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role', m.role, 'full', m.role = 'academy_owner' or m.scopes is null, 'scopes', to_jsonb(m.scopes), 'title', m.staff_title)
  from public.memberships m
  where m.academy_id = p_academy and m.user_id = auth.uid() and m.status = 'active' and m.role in ('academy_owner', 'academy_admin')
  order by case m.role when 'academy_owner' then 0 else 1 end
  limit 1;
$$;
revoke all on function public.my_academy_access(uuid) from public, anon;
grant execute on function public.my_academy_access(uuid) to authenticated;

-- ===== 20261119000032_classroom.sql =====
-- Migration 32: the classroom. Batches (a group of students taught together), a timetable of class sessions with a live-class link,
-- and attendance. We do not host video: the academy pastes a Zoom / Meet / Jitsi link and students open it from their dashboard.
--
-- Who may do what (migration 31 scopes):
--   * the owner, a full administrator and a helper holding the "classes" scope create batches, choose students and run the timetable;
--   * a teacher assigned to a batch runs that batch: sessions and attendance, but cannot change who is in it or who teaches it;
--   * a student sees only their own batches, those sessions (with the link) and their own attendance.
-- Clients can only read these tables. Every change goes through a function that checks the rules and says why in plain words.

-- ----------------------------------------------------------------------------------------------------------------- tables
-- A link we are willing to show students: https only, no spaces or markup characters, at most 500 characters. Null is fine.
create function public.is_https_link(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p is null or (char_length(p) between 12 and 500 and p ~* '^https://[^[:space:]<>"'']+$');
$$;

create table public.academy_batches (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  course_id uuid references public.courses (id) on delete set null,
  name text not null check (char_length(name) between 2 and 80),
  description text check (description is null or char_length(description) <= 500),
  teacher_id uuid references auth.users (id) on delete set null,
  join_url text check (public.is_https_link(join_url)),
  starts_on date,
  ends_on date,
  capacity integer check (capacity is null or capacity between 1 and 1000),
  status text not null default 'open' check (status in ('open', 'running', 'finished', 'archived')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (starts_on is null or ends_on is null or ends_on >= starts_on)
);
create unique index academy_batches_name_idx on public.academy_batches (academy_id, lower(name)) where status <> 'archived';
create index academy_batches_teacher_idx on public.academy_batches (teacher_id) where teacher_id is not null;
create trigger academy_batches_touch before update on public.academy_batches for each row execute function public.touch_updated_at();

create table public.batch_students (
  batch_id uuid not null references public.academy_batches (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  academy_id uuid not null references public.academies (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'left')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (batch_id, student_id)
);
create index batch_students_student_idx on public.batch_students (student_id, academy_id);

create table public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  batch_id uuid not null references public.academy_batches (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 140),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  join_url text check (public.is_https_link(join_url)),
  note text check (note is null or char_length(note) <= 500),
  status text not null default 'scheduled' check (status in ('scheduled', 'held', 'cancelled')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at - starts_at <= interval '8 hours')
);
create unique index class_sessions_slot_idx on public.class_sessions (batch_id, starts_at);
create index class_sessions_academy_idx on public.class_sessions (academy_id, starts_at);
create trigger class_sessions_touch before update on public.class_sessions for each row execute function public.touch_updated_at();

create table public.class_attendance (
  session_id uuid not null references public.class_sessions (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  batch_id uuid not null references public.academy_batches (id) on delete cascade,
  academy_id uuid not null references public.academies (id) on delete cascade,
  status text not null check (status in ('present', 'late', 'absent', 'excused')),
  note text check (note is null or char_length(note) <= 200),
  marked_by uuid references auth.users (id) on delete set null,
  marked_at timestamptz not null default now(),
  primary key (session_id, student_id)
);
create index class_attendance_student_idx on public.class_attendance (student_id, batch_id);

-- ------------------------------------------------------------------------------------------------------ access helpers
-- security definer so the policies below never recurse into each other.
create function public.can_run_batch(p_batch uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.academy_batches b
    where b.id = p_batch
      and (public.is_super_admin() or public.has_scope(b.academy_id, 'classes')
           or (b.teacher_id = auth.uid() and exists (
                 select 1 from public.memberships m
                 where m.academy_id = b.academy_id and m.user_id = auth.uid() and m.status = 'active' and m.role in ('instructor', 'academy_admin', 'academy_owner'))))
  );
$$;

create function public.can_see_batch(p_batch uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    public.can_run_batch(p_batch)
    or exists (
      select 1 from public.batch_students bs
      join public.memberships m on m.academy_id = bs.academy_id and m.user_id = bs.student_id and m.role = 'student' and m.status = 'active'
      where bs.batch_id = p_batch and bs.student_id = auth.uid() and bs.status = 'active'
    )
  );
$$;
revoke all on function public.can_run_batch(uuid), public.can_see_batch(uuid) from public;
grant execute on function public.can_run_batch(uuid), public.can_see_batch(uuid) to anon, authenticated;

-- ------------------------------------------------------------------------------------------------------------ RLS (read only)
alter table public.academy_batches enable row level security;
alter table public.batch_students enable row level security;
alter table public.class_sessions enable row level security;
alter table public.class_attendance enable row level security;

create policy batches_read on public.academy_batches for select to authenticated using (public.is_super_admin() or public.can_see_batch(id));
create policy batch_students_read on public.batch_students for select to authenticated
  using (student_id = auth.uid() or public.is_super_admin() or public.can_run_batch(batch_id));
create policy sessions_read on public.class_sessions for select to authenticated using (public.is_super_admin() or public.can_see_batch(batch_id));
create policy attendance_read on public.class_attendance for select to authenticated
  using (student_id = auth.uid() or public.is_super_admin() or public.can_run_batch(batch_id));

revoke all on public.academy_batches, public.batch_students, public.class_sessions, public.class_attendance from anon, authenticated;
grant select on public.academy_batches, public.batch_students, public.class_sessions, public.class_attendance to authenticated;

-- ------------------------------------------------------------------------------------------------------------- functions
-- Names of the academy's students, for pickers (add to a batch, record a fee). Names only, no contact details.
create function public.student_directory(p_academy uuid)
returns table (user_id uuid, full_name text, status public.membership_status)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'students') or public.has_scope(p_academy, 'classes') or public.has_scope(p_academy, 'fees')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
  select m.user_id, coalesce(nullif(p.full_name, ''), 'Student'), m.status
  from public.memberships m left join public.profiles p on p.id = m.user_id
  where m.academy_id = p_academy and m.role = 'student' and m.status in ('active', 'suspended')
  order by lower(coalesce(nullif(p.full_name, ''), 'Student')), m.created_at;
end $$;

-- Create (p_id null) or change a batch.
create function public.save_batch(
  p_academy uuid, p_id uuid default null, p_name text default null, p_course uuid default null, p_teacher uuid default null,
  p_join_url text default null, p_starts_on date default null, p_ends_on date default null, p_capacity integer default null,
  p_description text default null, p_status text default 'open'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id; v_name text := nullif(trim(coalesce(p_name, '')), ''); v_url text := nullif(trim(coalesce(p_join_url, '')), '');
  v_desc text := nullif(trim(coalesce(p_description, '')), ''); v_old public.academy_batches%rowtype; v_active integer;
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
    insert into public.academy_batches (academy_id, course_id, name, description, teacher_id, join_url, starts_on, ends_on, capacity, status, created_by)
    values (p_academy, p_course, v_name, v_desc, p_teacher, v_url, p_starts_on, p_ends_on, p_capacity, p_status, auth.uid()) returning id into v_id;
  else
    update public.academy_batches set course_id = p_course, name = v_name, description = v_desc, teacher_id = p_teacher, join_url = v_url,
      starts_on = p_starts_on, ends_on = p_ends_on, capacity = p_capacity, status = p_status where id = v_id;
  end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, case when p_id is null then 'batch.created' else 'batch.updated' end, 'batch', v_id::text, jsonb_build_object('name', v_name, 'status', p_status));
  return v_id;
end $$;

create function public.add_batch_students(p_batch uuid, p_students uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare b public.academy_batches%rowtype; v_ids uuid[]; v_new integer; v_active integer; v_bad integer;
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
  insert into public.batch_students (batch_id, student_id, academy_id) select p_batch, x, b.academy_id from unnest(v_ids) x
    on conflict (batch_id, student_id) do update set status = 'active', left_at = null, joined_at = case when public.batch_students.status = 'left' then now() else public.batch_students.joined_at end;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), b.academy_id, 'batch.students_added', 'batch', p_batch::text, jsonb_build_object('added', v_new));
  return v_new;
end $$;

create function public.remove_batch_student(p_batch uuid, p_student uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_academy uuid;
begin
  select academy_id into v_academy from public.academy_batches where id = p_batch;
  if v_academy is null or not (public.is_super_admin() or public.has_scope(v_academy, 'classes')) then raise exception 'Batch not found' using errcode = 'P0002'; end if;
  update public.batch_students set status = 'left', left_at = now() where batch_id = p_batch and student_id = p_student and status = 'active';
  if not found then raise exception 'That student is not in this batch' using errcode = 'P0002'; end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), v_academy, 'batch.student_removed', 'batch', p_batch::text, jsonb_build_object('student', p_student));
end $$;

-- A single class, or a change to one. Creating needs the "classes" scope or being the batch's teacher.
create function public.save_session(
  p_batch uuid, p_id uuid default null, p_title text default null, p_starts_at timestamptz default null, p_minutes integer default 60,
  p_join_url text default null, p_note text default null, p_status text default 'scheduled'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  b public.academy_batches%rowtype; v_id uuid := p_id; v_title text := nullif(trim(coalesce(p_title, '')), ''); v_url text := nullif(trim(coalesce(p_join_url, '')), '');
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  select * into b from public.academy_batches where id = p_batch;
  if not found or not public.can_run_batch(p_batch) then raise exception 'Batch not found' using errcode = 'P0002'; end if;
  if b.status = 'archived' then raise exception 'This batch is archived' using errcode = '55000'; end if;
  if p_starts_at is null then raise exception 'Choose the date and time of the class' using errcode = '22023'; end if;
  if p_minutes is null or p_minutes not between 10 and 480 then raise exception 'A class lasts 10 minutes to 8 hours' using errcode = '22023'; end if;
  if v_title is null or char_length(v_title) not between 2 and 140 then raise exception 'Give the class a title of 2 to 140 characters' using errcode = '22023'; end if;
  if v_url is not null and not public.is_https_link(v_url) then raise exception 'The class link must start with https://' using errcode = '22023'; end if;
  if v_note is not null and char_length(v_note) > 500 then raise exception 'Keep the note under 500 characters' using errcode = '22023'; end if;
  if p_status not in ('scheduled', 'held', 'cancelled') then raise exception 'Choose scheduled, held or cancelled' using errcode = '22023'; end if;
  if v_id is not null and not exists (select 1 from public.class_sessions where id = v_id and batch_id = p_batch) then raise exception 'Class not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.class_sessions where batch_id = p_batch and starts_at = p_starts_at and id is distinct from v_id) then
    raise exception 'This batch already has a class at that time' using errcode = '23505';
  end if;
  if v_id is null then
    insert into public.class_sessions (academy_id, batch_id, title, starts_at, ends_at, join_url, note, status, created_by)
    values (b.academy_id, p_batch, v_title, p_starts_at, p_starts_at + make_interval(mins => p_minutes), coalesce(v_url, b.join_url), v_note, p_status, auth.uid())
    returning id into v_id;
  else
    update public.class_sessions set title = v_title, starts_at = p_starts_at, ends_at = p_starts_at + make_interval(mins => p_minutes),
      join_url = v_url, note = v_note, status = p_status where id = v_id;
  end if;
  return v_id;
end $$;

-- Weekly timetable: "Monday and Wednesday at 5:30 pm for 12 weeks". Times are the academy's local time; p_weekdays use 1 = Monday ... 7 = Sunday.
create function public.schedule_sessions(
  p_batch uuid, p_title text, p_weekdays integer[], p_start_time time, p_minutes integer default 60, p_from date default current_date,
  p_weeks integer default 12, p_timezone text default 'Asia/Karachi', p_join_url text default null
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  b public.academy_batches%rowtype; v_title text := nullif(trim(coalesce(p_title, '')), ''); v_url text := nullif(trim(coalesce(p_join_url, '')), '');
  v_days integer[]; v_n integer; v_start timestamptz; v_day date; v_end_day date := p_from + (coalesce(p_weeks, 0) * 7);
  v_total integer := 0;
begin
  select * into b from public.academy_batches where id = p_batch;
  if not found or not public.can_run_batch(p_batch) then raise exception 'Batch not found' using errcode = 'P0002'; end if;
  if b.status = 'archived' then raise exception 'This batch is archived' using errcode = '55000'; end if;
  if v_title is null or char_length(v_title) not between 2 and 140 then raise exception 'Give the classes a title of 2 to 140 characters' using errcode = '22023'; end if;
  select coalesce(array_agg(distinct x order by x), '{}') into v_days from unnest(coalesce(p_weekdays, '{}')) x where x between 1 and 7;
  if cardinality(v_days) = 0 then raise exception 'Choose at least one day of the week' using errcode = '22023'; end if;
  if p_start_time is null then raise exception 'Choose the time the class starts' using errcode = '22023'; end if;
  if p_minutes is null or p_minutes not between 10 and 480 then raise exception 'A class lasts 10 minutes to 8 hours' using errcode = '22023'; end if;
  if p_from is null or p_from < current_date - 60 then raise exception 'Start the timetable no earlier than 60 days ago' using errcode = '22023'; end if;
  if p_weeks is null or p_weeks not between 1 and 52 then raise exception 'Choose 1 to 52 weeks' using errcode = '22023'; end if;
  if v_url is not null and not public.is_https_link(v_url) then raise exception 'The class link must start with https://' using errcode = '22023'; end if;
  begin perform now() at time zone p_timezone; exception when others then raise exception 'That time zone is not recognised' using errcode = '22023'; end;
  if cardinality(v_days) * p_weeks > 120 then raise exception 'That is more than 120 classes. Shorten the period.' using errcode = '22023'; end if;

  v_day := p_from;
  while v_day < v_end_day loop
    if extract(isodow from v_day)::integer = any (v_days) then
      v_start := (v_day::timestamp + p_start_time) at time zone p_timezone;
      insert into public.class_sessions (academy_id, batch_id, title, starts_at, ends_at, join_url, created_by)
      values (b.academy_id, p_batch, v_title, v_start, v_start + make_interval(mins => p_minutes), coalesce(v_url, b.join_url), auth.uid())
      on conflict (batch_id, starts_at) do nothing;
      get diagnostics v_n = row_count;
      v_total := v_total + v_n;
    end if;
    v_day := v_day + 1;
  end loop;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), b.academy_id, 'sessions.scheduled', 'batch', p_batch::text, jsonb_build_object('created', v_total, 'weeks', p_weeks));
  return v_total;
end $$;

create function public.delete_session(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.class_sessions%rowtype;
begin
  select * into s from public.class_sessions where id = p_id;
  if not found or not public.can_run_batch(s.batch_id) then raise exception 'Class not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.class_attendance where session_id = p_id) then raise exception 'Attendance was taken in this class. Cancel it instead.' using errcode = '55000'; end if;
  delete from public.class_sessions where id = p_id;
end $$;

-- The roster of one batch, for the people who run it. Names only.
create function public.batch_roster(p_batch uuid)
returns table (student_id uuid, full_name text, status text, joined_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_run_batch(p_batch) then raise exception 'Batch not found' using errcode = 'P0002'; end if;
  return query
  select bs.student_id, coalesce(nullif(p.full_name, ''), 'Student'), bs.status, bs.joined_at
  from public.batch_students bs left join public.profiles p on p.id = bs.student_id
  where bs.batch_id = p_batch
  order by (bs.status = 'active') desc, lower(coalesce(nullif(p.full_name, ''), 'Student'));
end $$;

-- The marking sheet for one class: every active student of the batch with whatever has been recorded so far.
create function public.attendance_sheet(p_session uuid)
returns table (student_id uuid, full_name text, status text, note text)
language plpgsql stable security definer set search_path = '' as $$
declare v_batch uuid;
begin
  select batch_id into v_batch from public.class_sessions where id = p_session;
  if v_batch is null or not public.can_run_batch(v_batch) then raise exception 'Class not found' using errcode = 'P0002'; end if;
  return query
  select bs.student_id, coalesce(nullif(p.full_name, ''), 'Student'), a.status, a.note
  from public.batch_students bs
  left join public.profiles p on p.id = bs.student_id
  left join public.class_attendance a on a.session_id = p_session and a.student_id = bs.student_id
  where bs.batch_id = v_batch and (bs.status = 'active' or a.status is not null)
  order by lower(coalesce(nullif(p.full_name, ''), 'Student'));
end $$;

-- Save the attendance for one class. p_marks is a list like [{"student_id": "...", "status": "present", "note": ""}].
create function public.mark_attendance(p_session uuid, p_marks jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare s public.class_sessions%rowtype; m jsonb; v_student uuid; v_status text; v_note text; v_n integer := 0;
begin
  select * into s from public.class_sessions where id = p_session for update;
  if not found or not public.can_run_batch(s.batch_id) then raise exception 'Class not found' using errcode = 'P0002'; end if;
  if s.status = 'cancelled' then raise exception 'This class was cancelled' using errcode = '55000'; end if;
  if s.starts_at > now() + interval '1 hour' then raise exception 'Attendance opens an hour before the class starts' using errcode = '55000'; end if;
  if p_marks is null or jsonb_typeof(p_marks) <> 'array' or jsonb_array_length(p_marks) = 0 then raise exception 'Mark at least one student' using errcode = '22023'; end if;
  if jsonb_array_length(p_marks) > 1000 then raise exception 'Too many students in one save' using errcode = '22023'; end if;
  for m in select * from jsonb_array_elements(p_marks) loop
    v_student := (m ->> 'student_id')::uuid;
    v_status := m ->> 'status';
    v_note := nullif(trim(coalesce(m ->> 'note', '')), '');
    if v_status is null or v_status not in ('present', 'late', 'absent', 'excused') then raise exception 'Mark each student present, late, absent or excused' using errcode = '22023'; end if;
    if v_note is not null and char_length(v_note) > 200 then raise exception 'Keep each note under 200 characters' using errcode = '22023'; end if;
    if not exists (select 1 from public.batch_students where batch_id = s.batch_id and student_id = v_student and status = 'active') then
      raise exception 'A student on the list is not in this batch' using errcode = '22023';
    end if;
    insert into public.class_attendance (session_id, student_id, batch_id, academy_id, status, note, marked_by)
    values (p_session, v_student, s.batch_id, s.academy_id, v_status, v_note, auth.uid())
    on conflict (session_id, student_id) do update set status = excluded.status, note = excluded.note, marked_by = excluded.marked_by, marked_at = now();
    v_n := v_n + 1;
  end loop;
  update public.class_sessions set status = 'held' where id = p_session and status = 'scheduled';
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), s.academy_id, 'attendance.marked', 'class_session', p_session::text, jsonb_build_object('students', v_n));
  return v_n;
end $$;

-- Attendance per student for one batch. Excused classes are left out of the percentage; unmarked classes are not counted at all.
create function public.batch_attendance_report(p_batch uuid)
returns table (student_id uuid, full_name text, held integer, present integer, late integer, absent integer, excused integer, percent integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_run_batch(p_batch) then raise exception 'Batch not found' using errcode = 'P0002'; end if;
  return query
  select t.student_id, t.full_name, (select count(*)::integer from public.class_sessions cs where cs.batch_id = p_batch and cs.status = 'held'),
         t.present, t.late, t.absent, t.excused,
         case when t.present + t.late + t.absent = 0 then null else round(100.0 * (t.present + t.late) / (t.present + t.late + t.absent))::integer end
  from (
    select bs.student_id, coalesce(nullif(p.full_name, ''), 'Student') as full_name,
           count(*) filter (where a.status = 'present')::integer as present, count(*) filter (where a.status = 'late')::integer as late,
           count(*) filter (where a.status = 'absent')::integer as absent, count(*) filter (where a.status = 'excused')::integer as excused
    from public.batch_students bs
    left join public.profiles p on p.id = bs.student_id
    left join public.class_attendance a on a.batch_id = bs.batch_id and a.student_id = bs.student_id
    where bs.batch_id = p_batch and bs.status = 'active'
    group by bs.student_id, p.full_name
  ) t
  order by lower(t.full_name);
end $$;

-- The signed-in student's own attendance, one row per batch they attend in this academy.
create function public.my_attendance(p_academy uuid)
returns table (batch_id uuid, batch_name text, held integer, present integer, late integer, absent integer, excused integer, percent integer, next_class timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.is_academy_student(p_academy) then return; end if;
  return query
  select t.batch_id, t.name, t.held, t.present, t.late, t.absent, t.excused,
         case when t.present + t.late + t.absent = 0 then null else round(100.0 * (t.present + t.late) / (t.present + t.late + t.absent))::integer end,
         t.next_class
  from (
    select b.id as batch_id, b.name,
           (select count(*)::integer from public.class_sessions cs where cs.batch_id = b.id and cs.status = 'held') as held,
           count(*) filter (where a.status = 'present')::integer as present, count(*) filter (where a.status = 'late')::integer as late,
           count(*) filter (where a.status = 'absent')::integer as absent, count(*) filter (where a.status = 'excused')::integer as excused,
           (select min(cs.starts_at) from public.class_sessions cs where cs.batch_id = b.id and cs.status = 'scheduled' and cs.ends_at > now()) as next_class
    from public.batch_students bs
    join public.academy_batches b on b.id = bs.batch_id and b.academy_id = p_academy and b.status <> 'archived'
    left join public.class_attendance a on a.batch_id = b.id and a.student_id = bs.student_id
    where bs.student_id = auth.uid() and bs.status = 'active'
    group by b.id, b.name
  ) t
  order by t.name;
end $$;

revoke execute on function
  public.student_directory(uuid), public.save_batch(uuid, uuid, text, uuid, uuid, text, date, date, integer, text, text),
  public.add_batch_students(uuid, uuid[]), public.remove_batch_student(uuid, uuid),
  public.save_session(uuid, uuid, text, timestamptz, integer, text, text, text),
  public.schedule_sessions(uuid, text, integer[], time, integer, date, integer, text, text), public.delete_session(uuid),
  public.batch_roster(uuid), public.attendance_sheet(uuid), public.mark_attendance(uuid, jsonb),
  public.batch_attendance_report(uuid), public.my_attendance(uuid)
from public, anon;
grant execute on function
  public.student_directory(uuid), public.save_batch(uuid, uuid, text, uuid, uuid, text, date, date, integer, text, text),
  public.add_batch_students(uuid, uuid[]), public.remove_batch_student(uuid, uuid),
  public.save_session(uuid, uuid, text, timestamptz, integer, text, text, text),
  public.schedule_sessions(uuid, text, integer[], time, integer, date, integer, text, text), public.delete_session(uuid),
  public.batch_roster(uuid), public.attendance_sheet(uuid), public.mark_attendance(uuid, jsonb),
  public.batch_attendance_report(uuid), public.my_attendance(uuid)
to authenticated;

-- ===== 20261119000033_fees.sql =====
-- Migration 33: the fee ledger. An academy charges its students (one fee, or a fee split into instalments, for one student or a whole
-- batch), records what it collects, and lets students send proof of a bank or wallet transfer for the academy to approve.
-- Every approved payment gets a receipt number. Money is in paisa (1/100 of a rupee), always whole numbers.
--
-- Who may do what: the owner, a full administrator and a helper holding the "fees" scope (migration 31) run the ledger. Teachers
-- and other helpers see none of it. A student sees only their own fees and payments. Clients can only read; every change goes
-- through a function that checks the rules and explains a refusal in plain words.
--
-- The academy's own money is not handled here: students pay the academy directly (bank, JazzCash, Easypaisa, cash) and the
-- academy marks it received. The platform never holds student fees.

-- "Today" for due dates and overdue checks. One place to change if the platform ever serves another time zone.
create function public.local_today() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Karachi')::date; $$;

-- ----------------------------------------------------------------------------------------------------------------- tables
create table public.fee_settings (
  academy_id uuid primary key references public.academies (id) on delete cascade,
  payment_instructions text check (payment_instructions is null or char_length(payment_instructions) <= 1500),
  receipt_prefix text not null default 'R' check (receipt_prefix ~ '^[A-Z0-9]{1,6}$'),
  next_receipt integer not null default 1 check (next_receipt >= 1),
  receipt_footer text check (receipt_footer is null or char_length(receipt_footer) <= 300),
  updated_at timestamptz not null default now()
);
create trigger fee_settings_touch before update on public.fee_settings for each row execute function public.touch_updated_at();

create table public.student_fees (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  charge_id uuid not null,                                 -- every fee made by one "charge students" action shares this
  student_id uuid not null references auth.users (id) on delete cascade,
  batch_id uuid references public.academy_batches (id) on delete set null,
  course_id uuid references public.courses (id) on delete set null,
  title text not null check (char_length(title) between 2 and 140),
  installment_no integer not null default 1 check (installment_no >= 1),
  installment_of integer not null default 1 check (installment_of between 1 and 24),
  amount_paisa integer not null check (amount_paisa between 100 and 500000000),
  discount_paisa integer not null default 0 check (discount_paisa >= 0),
  discount_note text check (discount_note is null or char_length(discount_note) <= 140),
  due_on date not null,
  note text check (note is null or char_length(note) <= 300),
  cancelled_at timestamptz,
  cancel_reason text check (cancel_reason is null or char_length(cancel_reason) <= 300),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (discount_paisa < amount_paisa),
  check (installment_no <= installment_of)
);
create index student_fees_student_idx on public.student_fees (academy_id, student_id, due_on);
create index student_fees_due_idx on public.student_fees (academy_id, due_on) where cancelled_at is null;
create index student_fees_charge_idx on public.student_fees (charge_id);
create unique index student_fees_no_double_idx on public.student_fees (academy_id, student_id, lower(title), due_on, installment_no) where cancelled_at is null;
create trigger student_fees_touch before update on public.student_fees for each row execute function public.touch_updated_at();

create table public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  fee_id uuid not null references public.student_fees (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  amount_paisa integer not null check (amount_paisa > 0),
  method text not null check (method in ('cash', 'bank_transfer', 'jazzcash', 'easypaisa', 'card', 'other')),
  reference text check (reference is null or char_length(reference) between 3 and 64),
  paid_on date not null default current_date,
  status text not null default 'approved' check (status in ('pending', 'approved', 'rejected', 'voided')),
  source text not null check (source in ('academy', 'student')),
  proof_path text,                                         -- object name in the private fee-proofs bucket
  note text check (note is null or char_length(note) <= 300),
  receipt_no text,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  reject_reason text check (reject_reason is null or char_length(reject_reason) <= 300),
  recorded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (status not in ('approved', 'voided') or receipt_no is not null),
  check (source <> 'student' or proof_path is not null)
);
create index fee_payments_fee_idx on public.fee_payments (fee_id);
create index fee_payments_academy_idx on public.fee_payments (academy_id, status, created_at desc);
create index fee_payments_student_idx on public.fee_payments (student_id, created_at desc);
create unique index fee_payments_receipt_idx on public.fee_payments (academy_id, receipt_no) where receipt_no is not null;
-- The same transaction ID cannot back two live payments in one academy.
create unique index fee_payments_reference_idx on public.fee_payments (academy_id, lower(reference)) where reference is not null and status in ('pending', 'approved');

-- ------------------------------------------------------------------------------------------------------------ RLS (read only)
alter table public.fee_settings enable row level security;
alter table public.student_fees enable row level security;
alter table public.fee_payments enable row level security;

create policy fee_settings_read on public.fee_settings for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'fees') or public.is_academy_student(academy_id));
create policy student_fees_read on public.student_fees for select to authenticated
  using (student_id = auth.uid() or public.is_super_admin() or public.has_scope(academy_id, 'fees'));
create policy fee_payments_read on public.fee_payments for select to authenticated
  using (student_id = auth.uid() or public.is_super_admin() or public.has_scope(academy_id, 'fees'));

revoke all on public.fee_settings, public.student_fees, public.fee_payments from anon, authenticated;
grant select on public.fee_settings, public.student_fees, public.fee_payments to authenticated;

-- ------------------------------------------------------------------------------------------- storage: private payment proofs
-- Object names are <academy_id>/<student_id>/<anything>/<file>. A student uploads into their own folder of an academy they belong
-- to; they and that academy's fee staff read it. The bucket is not public.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('fee-proofs', 'fee-proofs', false, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy fee_proofs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'fee-proofs' and (storage.foldername(name))[2] = auth.uid()::text
    and public.is_academy_student(((storage.foldername(name))[1])::uuid));
create policy fee_proofs_read on storage.objects for select to authenticated
  using (bucket_id = 'fee-proofs' and ((storage.foldername(name))[2] = auth.uid()::text
    or public.is_super_admin() or public.has_scope(((storage.foldername(name))[1])::uuid, 'fees')));

-- ------------------------------------------------------------------------------------------------------- internal helpers
-- Every fee with what has been paid, what is waiting for approval, what is left, and its state. No permission check: callers add it.
create function public.fee_rows(p_academy uuid, p_student uuid default null)
returns table (fee_id uuid, charge_id uuid, student_id uuid, batch_id uuid, title text, installment_no integer, installment_of integer,
               amount_paisa integer, discount_paisa integer, net_paisa integer, paid_paisa bigint, pending_paisa bigint, balance_paisa bigint,
               due_on date, state text, note text, discount_note text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select f.id, f.charge_id, f.student_id, f.batch_id, f.title, f.installment_no, f.installment_of, f.amount_paisa, f.discount_paisa,
         f.amount_paisa - f.discount_paisa, coalesce(x.paid, 0)::bigint, coalesce(x.pending, 0)::bigint,
         greatest(f.amount_paisa - f.discount_paisa - coalesce(x.paid, 0), 0)::bigint, f.due_on,
         case when f.cancelled_at is not null then 'cancelled'
              when f.amount_paisa - f.discount_paisa - coalesce(x.paid, 0) <= 0 then 'paid'
              when f.due_on < public.local_today() then 'overdue' else 'due' end,
         f.note, f.discount_note, f.created_at
  from public.student_fees f
  left join lateral (
    select sum(p.amount_paisa) filter (where p.status = 'approved') as paid, sum(p.amount_paisa) filter (where p.status = 'pending') as pending
    from public.fee_payments p where p.fee_id = f.id
  ) x on true
  where f.academy_id = p_academy and (p_student is null or f.student_id = p_student);
$$;

-- The next receipt number for an academy, e.g. R-00042. Atomic: two payments approved at once get different numbers.
create function public.allocate_receipt(p_academy uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_prefix text; v_no integer;
begin
  insert into public.fee_settings (academy_id) values (p_academy) on conflict (academy_id) do nothing;
  update public.fee_settings set next_receipt = next_receipt + 1 where academy_id = p_academy returning receipt_prefix, next_receipt - 1 into v_prefix, v_no;
  return v_prefix || '-' || lpad(v_no::text, 5, '0');
end $$;

revoke all on function public.fee_rows(uuid, uuid), public.allocate_receipt(uuid), public.local_today() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------- settings
create function public.save_fee_settings(p_academy uuid, p_instructions text default null, p_prefix text default 'R', p_footer text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_ins text := nullif(trim(coalesce(p_instructions, '')), ''); v_foot text := nullif(trim(coalesce(p_footer, '')), ''); v_prefix text := upper(trim(coalesce(p_prefix, 'R')));
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v_ins is not null and char_length(v_ins) > 1500 then raise exception 'Keep the payment instructions under 1500 characters' using errcode = '22023'; end if;
  if v_foot is not null and char_length(v_foot) > 300 then raise exception 'Keep the receipt footer under 300 characters' using errcode = '22023'; end if;
  if v_prefix !~ '^[A-Z0-9]{1,6}$' then raise exception 'The receipt prefix is 1 to 6 letters or digits' using errcode = '22023'; end if;
  insert into public.fee_settings (academy_id, payment_instructions, receipt_prefix, receipt_footer) values (p_academy, v_ins, v_prefix, v_foot)
  on conflict (academy_id) do update set payment_instructions = excluded.payment_instructions, receipt_prefix = excluded.receipt_prefix, receipt_footer = excluded.receipt_footer;
end $$;

-- ------------------------------------------------------------------------------------------------------------- charging
-- Charge students: a list, a whole batch, or both. p_installments > 1 splits it into equal parts due p_every_months apart; any leftover
-- paisa goes on the last part. A discount is spread across the parts in proportion.
create function public.create_fees(
  p_academy uuid, p_title text, p_amount_paisa integer, p_due_on date, p_students uuid[] default null, p_batch uuid default null, p_course uuid default null,
  p_discount_paisa integer default 0, p_discount_note text default null, p_installments integer default 1, p_every_months integer default 1, p_note text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_title text := nullif(trim(coalesce(p_title, '')), ''); v_note text := nullif(trim(coalesce(p_note, '')), ''); v_dnote text := nullif(trim(coalesce(p_discount_note, '')), '');
  v_ids uuid[]; v_charge uuid := gen_random_uuid(); v_base integer; v_rem integer; v_amt integer; v_disc integer; v_disc_sum integer := 0; v_i integer; v_clash integer;
  v_dates date[] := '{}'; v_discount integer := coalesce(p_discount_paisa, 0); v_n integer := coalesce(p_installments, 1); v_every integer := coalesce(p_every_months, 1);
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v_title is null or char_length(v_title) not between 2 and 140 then raise exception 'Give the fee a name of 2 to 140 characters' using errcode = '22023'; end if;
  if p_amount_paisa is null or p_amount_paisa not between 100 and 500000000 then raise exception 'The amount must be between Rs 1 and Rs 5,000,000' using errcode = '22023'; end if;
  if v_discount < 0 or v_discount >= p_amount_paisa then raise exception 'The discount must be less than the fee' using errcode = '22023'; end if;
  if v_n not between 1 and 24 then raise exception 'Choose 1 to 24 instalments' using errcode = '22023'; end if;
  if v_every not between 1 and 12 then raise exception 'Instalments can be 1 to 12 months apart' using errcode = '22023'; end if;
  if p_amount_paisa / v_n < 100 then raise exception 'Each instalment must be at least Rs 1' using errcode = '22023'; end if;
  if p_due_on is null or p_due_on < public.local_today() - 365 or p_due_on > public.local_today() + 730 then raise exception 'Choose a due date within the next two years' using errcode = '22023'; end if;
  if v_note is not null and char_length(v_note) > 300 then raise exception 'Keep the note under 300 characters' using errcode = '22023'; end if;
  if v_dnote is not null and char_length(v_dnote) > 140 then raise exception 'Keep the discount reason under 140 characters' using errcode = '22023'; end if;
  if p_course is not null and not exists (select 1 from public.courses where id = p_course and academy_id = p_academy and deleted_at is null) then
    raise exception 'That course does not belong to this academy' using errcode = '22023';
  end if;
  if p_batch is not null and not exists (select 1 from public.academy_batches where id = p_batch and academy_id = p_academy) then
    raise exception 'That batch does not belong to this academy' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct x), '{}') into v_ids from (
    select unnest(coalesce(p_students, '{}')) as x
    union select bs.student_id from public.batch_students bs where bs.batch_id = p_batch and bs.status = 'active'
  ) s;
  if cardinality(v_ids) = 0 then raise exception 'Choose at least one student or a batch' using errcode = '22023'; end if;
  if cardinality(v_ids) > 500 then raise exception 'Charge up to 500 students at a time' using errcode = '22023'; end if;
  if exists (select 1 from unnest(v_ids) x where not exists (
       select 1 from public.memberships m where m.academy_id = p_academy and m.user_id = x and m.role = 'student' and m.status = 'active')) then
    raise exception 'Only active students of this academy can be charged' using errcode = '22023';
  end if;

  for v_i in 1..v_n loop v_dates := v_dates || (p_due_on + make_interval(months => (v_i - 1) * v_every))::date; end loop;
  select count(distinct f.student_id) into v_clash from public.student_fees f
    where f.academy_id = p_academy and f.student_id = any (v_ids) and lower(f.title) = lower(v_title) and f.cancelled_at is null and f.due_on = any (v_dates);
  if v_clash > 0 then
    raise exception '% of these students already have a fee called "%" due on the same date. Change the name or the date.', v_clash, v_title using errcode = '23505';
  end if;

  v_base := p_amount_paisa / v_n; v_rem := p_amount_paisa - v_base * v_n;
  for v_i in 1..v_n loop
    v_amt := v_base + case when v_i = v_n then v_rem else 0 end;
    v_disc := case when v_i < v_n then round(v_amt::numeric * v_discount / p_amount_paisa)::integer else v_discount - v_disc_sum end;
    v_disc := greatest(least(v_disc, v_amt - 1), 0);
    v_disc_sum := v_disc_sum + v_disc;
    insert into public.student_fees (academy_id, charge_id, student_id, batch_id, course_id, title, installment_no, installment_of, amount_paisa, discount_paisa, discount_note, due_on, note, created_by)
    select p_academy, v_charge, s, p_batch, p_course, v_title, v_i, v_n, v_amt, v_disc, case when v_disc > 0 then v_dnote end, v_dates[v_i], v_note, auth.uid()
    from unnest(v_ids) s;
  end loop;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'fees.charged', 'fee_charge', v_charge::text,
          jsonb_build_object('title', v_title, 'students', cardinality(v_ids), 'installments', v_n, 'amount_paisa', p_amount_paisa, 'discount_paisa', v_discount));
  return jsonb_build_object('charge_id', v_charge, 'students', cardinality(v_ids), 'fees', cardinality(v_ids) * v_n);
end $$;

-- Change the name, due date, discount or note of one fee. The amount is fixed: cancel and charge again to change it.
create function public.update_fee(p_fee uuid, p_title text, p_due_on date, p_discount_paisa integer default 0, p_discount_note text default null, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.student_fees%rowtype; v_title text := nullif(trim(coalesce(p_title, '')), ''); v_disc integer := coalesce(p_discount_paisa, 0); v_paid bigint;
begin
  select * into f from public.student_fees where id = p_fee for update;
  if not found or not (public.is_super_admin() or public.has_scope(f.academy_id, 'fees')) then raise exception 'Fee not found' using errcode = 'P0002'; end if;
  if f.cancelled_at is not null then raise exception 'This fee was cancelled' using errcode = '55000'; end if;
  if v_title is null or char_length(v_title) not between 2 and 140 then raise exception 'Give the fee a name of 2 to 140 characters' using errcode = '22023'; end if;
  if p_due_on is null then raise exception 'Choose a due date' using errcode = '22023'; end if;
  if v_disc < 0 or v_disc >= f.amount_paisa then raise exception 'The discount must be less than the fee' using errcode = '22023'; end if;
  select coalesce(sum(amount_paisa), 0) into v_paid from public.fee_payments where fee_id = p_fee and status = 'approved';
  if f.amount_paisa - v_disc < v_paid then raise exception 'Rs % has already been paid on this fee, so the discount cannot be that large', (v_paid / 100) using errcode = '22023'; end if;
  if exists (select 1 from public.student_fees x where x.academy_id = f.academy_id and x.student_id = f.student_id and lower(x.title) = lower(v_title) and x.due_on = p_due_on
             and x.installment_no = f.installment_no and x.cancelled_at is null and x.id <> p_fee) then
    raise exception 'This student already has a fee with that name and due date' using errcode = '23505';
  end if;
  update public.student_fees set title = v_title, due_on = p_due_on, discount_paisa = v_disc, discount_note = case when v_disc > 0 then nullif(trim(coalesce(p_discount_note, '')), '') end,
    note = nullif(trim(coalesce(p_note, '')), '') where id = p_fee;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), f.academy_id, 'fee.updated', 'fee', p_fee::text, jsonb_build_object('due_on', p_due_on, 'discount_paisa', v_disc));
end $$;

-- Cancel every fee of one charge that has nothing paid on it. Returns how many were cancelled and how many were kept.
create function public.cancel_charge(p_academy uuid, p_charge uuid, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_reason text := nullif(trim(coalesce(p_reason, '')), ''); v_cancelled integer; v_kept integer;
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v_reason is not null and char_length(v_reason) > 300 then raise exception 'Keep the reason under 300 characters' using errcode = '22023'; end if;
  if not exists (select 1 from public.student_fees where academy_id = p_academy and charge_id = p_charge) then raise exception 'Fee not found' using errcode = 'P0002'; end if;
  update public.fee_payments set status = 'rejected', decided_by = auth.uid(), decided_at = now(), reject_reason = 'The fee was cancelled'
    where status = 'pending' and fee_id in (select id from public.student_fees where academy_id = p_academy and charge_id = p_charge and cancelled_at is null
      and not exists (select 1 from public.fee_payments a where a.fee_id = student_fees.id and a.status = 'approved'));
  with c as (
    update public.student_fees f set cancelled_at = now(), cancel_reason = v_reason
    where f.academy_id = p_academy and f.charge_id = p_charge and f.cancelled_at is null
      and not exists (select 1 from public.fee_payments a where a.fee_id = f.id and a.status = 'approved')
    returning 1
  ) select count(*) into v_cancelled from c;
  select count(*) into v_kept from public.student_fees f where f.academy_id = p_academy and f.charge_id = p_charge and f.cancelled_at is null;
  if v_cancelled > 0 then
    insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
    values (auth.uid(), p_academy, 'fees.cancelled', 'fee_charge', p_charge::text, jsonb_build_object('cancelled', v_cancelled, 'kept', v_kept));
  end if;
  return jsonb_build_object('cancelled', v_cancelled, 'kept', v_kept);
end $$;

-- ---------------------------------------------------------------------------------------------------------------- payments
-- The academy records money it received (cash handed over, a transfer it can see). Approved straight away with a receipt number.
create function public.record_fee_payment(p_fee uuid, p_amount_paisa integer, p_method text, p_reference text default null, p_paid_on date default null, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare f public.student_fees%rowtype; v_paid bigint; v_ref text := nullif(trim(coalesce(p_reference, '')), ''); v_on date := coalesce(p_paid_on, public.local_today()); v_id uuid; v_receipt text;
begin
  select * into f from public.student_fees where id = p_fee for update;
  if not found or not (public.is_super_admin() or public.has_scope(f.academy_id, 'fees')) then raise exception 'Fee not found' using errcode = 'P0002'; end if;
  if f.cancelled_at is not null then raise exception 'This fee was cancelled' using errcode = '55000'; end if;
  if p_method not in ('cash', 'bank_transfer', 'jazzcash', 'easypaisa', 'card', 'other') then raise exception 'Choose how it was paid' using errcode = '22023'; end if;
  if p_amount_paisa is null or p_amount_paisa < 100 then raise exception 'Enter the amount received (at least Rs 1)' using errcode = '22023'; end if;
  if v_ref is not null and char_length(v_ref) not between 3 and 64 then raise exception 'The reference is 3 to 64 characters' using errcode = '22023'; end if;
  if v_on > public.local_today() then raise exception 'The payment date cannot be in the future' using errcode = '22023'; end if;
  if v_on < public.local_today() - 730 then raise exception 'That payment date is too far back' using errcode = '22023'; end if;
  select coalesce(sum(amount_paisa), 0) into v_paid from public.fee_payments where fee_id = p_fee and status = 'approved';
  if p_amount_paisa > f.amount_paisa - f.discount_paisa - v_paid then
    raise exception 'Only Rs % is still owed on this fee', ((f.amount_paisa - f.discount_paisa - v_paid) / 100) using errcode = '22023';
  end if;
  if v_ref is not null and exists (select 1 from public.fee_payments where academy_id = f.academy_id and lower(reference) = lower(v_ref) and status in ('pending', 'approved')) then
    raise exception 'That reference has already been recorded' using errcode = '23505';
  end if;
  v_receipt := public.allocate_receipt(f.academy_id);
  insert into public.fee_payments (academy_id, fee_id, student_id, amount_paisa, method, reference, paid_on, status, source, note, receipt_no, decided_by, decided_at, recorded_by)
  values (f.academy_id, p_fee, f.student_id, p_amount_paisa, p_method, v_ref, v_on, 'approved', 'academy', nullif(trim(coalesce(p_note, '')), ''), v_receipt, auth.uid(), now(), auth.uid())
  returning id into v_id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), f.academy_id, 'fee_payment.recorded', 'fee_payment', v_id::text, jsonb_build_object('amount_paisa', p_amount_paisa, 'method', p_method, 'receipt', v_receipt));
  return v_id;
end $$;

-- A student says they paid and attaches the transfer screenshot or receipt. It waits for the academy to approve.
create function public.submit_fee_payment(p_fee uuid, p_amount_paisa integer, p_method text, p_reference text, p_proof_path text, p_paid_on date default null, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare f public.student_fees%rowtype; v_paid bigint; v_pending bigint; v_ref text := nullif(trim(coalesce(p_reference, '')), ''); v_on date := coalesce(p_paid_on, public.local_today()); v_id uuid; v_prefix text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into f from public.student_fees where id = p_fee for update;
  if not found or f.student_id <> auth.uid() then raise exception 'Fee not found' using errcode = 'P0002'; end if;
  if f.cancelled_at is not null then raise exception 'This fee was cancelled' using errcode = '55000'; end if;
  if not public.is_academy_student(f.academy_id) then raise exception 'Your account at this academy is not active' using errcode = '42501'; end if;
  if p_method not in ('bank_transfer', 'jazzcash', 'easypaisa', 'card', 'other') then raise exception 'Choose how you paid. Cash is recorded by the academy.' using errcode = '22023'; end if;
  if p_amount_paisa is null or p_amount_paisa < 100 then raise exception 'Enter the amount you paid (at least Rs 1)' using errcode = '22023'; end if;
  if v_ref is null or char_length(v_ref) not between 4 and 64 then raise exception 'Enter the transaction ID shown on your receipt (4 to 64 characters)' using errcode = '22023'; end if;
  if v_on > public.local_today() then raise exception 'The payment date cannot be in the future' using errcode = '22023'; end if;
  if v_on < public.local_today() - 90 then raise exception 'Payments older than 90 days cannot be submitted. Contact the academy.' using errcode = '22023'; end if;
  v_prefix := f.academy_id::text || '/' || auth.uid()::text || '/';
  if p_proof_path is null or left(p_proof_path, char_length(v_prefix)) <> v_prefix or p_proof_path like '%..%'
     or not exists (select 1 from storage.objects where bucket_id = 'fee-proofs' and name = p_proof_path) then
    raise exception 'Upload a screenshot or photo of your payment receipt' using errcode = '22023';
  end if;
  select coalesce(sum(amount_paisa) filter (where status = 'approved'), 0), coalesce(sum(amount_paisa) filter (where status = 'pending'), 0)
    into v_paid, v_pending from public.fee_payments where fee_id = p_fee;
  if (select count(*) from public.fee_payments where fee_id = p_fee and status = 'pending') >= 3 then
    raise exception 'You already have payments waiting for approval on this fee' using errcode = '55000';
  end if;
  if p_amount_paisa > f.amount_paisa - f.discount_paisa - v_paid - v_pending then
    raise exception 'Only Rs % is still owed on this fee', (greatest(f.amount_paisa - f.discount_paisa - v_paid - v_pending, 0) / 100) using errcode = '22023';
  end if;
  if exists (select 1 from public.fee_payments where academy_id = f.academy_id and lower(reference) = lower(v_ref) and status in ('pending', 'approved')) then
    raise exception 'That transaction ID has already been submitted' using errcode = '23505';
  end if;
  insert into public.fee_payments (academy_id, fee_id, student_id, amount_paisa, method, reference, paid_on, status, source, proof_path, note, recorded_by)
  values (f.academy_id, p_fee, auth.uid(), p_amount_paisa, p_method, v_ref, v_on, 'pending', 'student', p_proof_path, nullif(trim(coalesce(p_note, '')), ''), auth.uid())
  returning id into v_id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), f.academy_id, 'fee_payment.submitted', 'fee_payment', v_id::text, jsonb_build_object('amount_paisa', p_amount_paisa, 'method', p_method));
  return v_id;
end $$;

-- Approve or reject a payment a student submitted.
create function public.decide_fee_payment(p_payment uuid, p_approve boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.fee_payments%rowtype; f public.student_fees%rowtype; v_paid bigint; v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  select * into p from public.fee_payments where id = p_payment for update;
  if not found or not (public.is_super_admin() or public.has_scope(p.academy_id, 'fees')) then raise exception 'Payment not found' using errcode = 'P0002'; end if;
  if p.status <> 'pending' then raise exception 'This payment has already been decided' using errcode = '55000'; end if;
  if v_reason is not null and char_length(v_reason) > 300 then raise exception 'Keep the reason under 300 characters' using errcode = '22023'; end if;
  select * into f from public.student_fees where id = p.fee_id for update;
  if p_approve is null then raise exception 'Choose approve or reject' using errcode = '22023'; end if;
  if p_approve then
    if f.cancelled_at is not null then raise exception 'This fee was cancelled, so the payment cannot be approved' using errcode = '55000'; end if;
    select coalesce(sum(amount_paisa), 0) into v_paid from public.fee_payments where fee_id = p.fee_id and status = 'approved';
    if p.amount_paisa > f.amount_paisa - f.discount_paisa - v_paid then
      raise exception 'Only Rs % is still owed on this fee, less than this payment', ((f.amount_paisa - f.discount_paisa - v_paid) / 100) using errcode = '22023';
    end if;
    update public.fee_payments set status = 'approved', receipt_no = public.allocate_receipt(p.academy_id), decided_by = auth.uid(), decided_at = now(), reject_reason = null where id = p_payment;
  else
    if v_reason is null then raise exception 'Tell the student why the payment was rejected' using errcode = '22023'; end if;
    update public.fee_payments set status = 'rejected', decided_by = auth.uid(), decided_at = now(), reject_reason = v_reason where id = p_payment;
  end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p.academy_id, case when p_approve then 'fee_payment.approved' else 'fee_payment.rejected' end, 'fee_payment', p_payment::text, jsonb_build_object('amount_paisa', p.amount_paisa));
end $$;

-- Take back a payment that was recorded by mistake. The receipt number stays on file, marked void.
create function public.void_fee_payment(p_payment uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.fee_payments%rowtype; v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  select * into p from public.fee_payments where id = p_payment for update;
  if not found or not (public.is_super_admin() or public.has_scope(p.academy_id, 'fees')) then raise exception 'Payment not found' using errcode = 'P0002'; end if;
  if p.status <> 'approved' then raise exception 'Only an approved payment can be voided' using errcode = '55000'; end if;
  if v_reason is null or char_length(v_reason) not between 3 and 300 then raise exception 'Say why this payment is being voided (3 to 300 characters)' using errcode = '22023'; end if;
  update public.fee_payments set status = 'voided', decided_by = auth.uid(), decided_at = now(), reject_reason = v_reason where id = p_payment;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p.academy_id, 'fee_payment.voided', 'fee_payment', p_payment::text, jsonb_build_object('amount_paisa', p.amount_paisa, 'receipt', p.receipt_no, 'reason', v_reason));
end $$;

-- ----------------------------------------------------------------------------------------------------------------- reading
-- The academy's ledger. p_state: due, overdue, open (due or overdue), paid, cancelled; null = everything. p_limit up to 5000 so it can feed a CSV.
create function public.fee_ledger(
  p_academy uuid, p_state text default null, p_student uuid default null, p_batch uuid default null, p_charge uuid default null,
  p_from date default null, p_to date default null, p_limit integer default 200, p_offset integer default 0
) returns table (fee_id uuid, charge_id uuid, student_id uuid, student_name text, batch_id uuid, batch_name text, title text, installment_no integer, installment_of integer,
                 amount_paisa integer, discount_paisa integer, net_paisa integer, paid_paisa bigint, pending_paisa bigint, balance_paisa bigint,
                 due_on date, state text, note text, discount_note text, created_at timestamptz, total_rows bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_state is not null and p_state not in ('due', 'overdue', 'open', 'paid', 'cancelled') then raise exception 'Unknown fee state' using errcode = '22023'; end if;
  return query
  select r.fee_id, r.charge_id, r.student_id, coalesce(nullif(pr.full_name, ''), 'Student'), r.batch_id, b.name, r.title, r.installment_no, r.installment_of,
         r.amount_paisa, r.discount_paisa, r.net_paisa, r.paid_paisa, r.pending_paisa, r.balance_paisa, r.due_on, r.state, r.note, r.discount_note, r.created_at,
         count(*) over ()
  from public.fee_rows(p_academy, p_student) r
  left join public.profiles pr on pr.id = r.student_id
  left join public.academy_batches b on b.id = r.batch_id
  where (p_state is null or r.state = p_state or (p_state = 'open' and r.state in ('due', 'overdue')))
    and (p_batch is null or r.batch_id = p_batch) and (p_charge is null or r.charge_id = p_charge)
    and (p_from is null or r.due_on >= p_from) and (p_to is null or r.due_on <= p_to)
  order by (r.state = 'overdue') desc, r.due_on, lower(coalesce(nullif(pr.full_name, ''), 'Student')), r.installment_no
  limit greatest(1, least(coalesce(p_limit, 200), 5000)) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- A student's own fees in one academy.
create function public.my_fees(p_academy uuid)
returns table (fee_id uuid, title text, installment_no integer, installment_of integer, amount_paisa integer, discount_paisa integer, net_paisa integer,
               paid_paisa bigint, pending_paisa bigint, balance_paisa bigint, due_on date, state text, note text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return query
  select r.fee_id, r.title, r.installment_no, r.installment_of, r.amount_paisa, r.discount_paisa, r.net_paisa, r.paid_paisa, r.pending_paisa, r.balance_paisa, r.due_on, r.state, r.note
  from public.fee_rows(p_academy, auth.uid()) r
  where r.state <> 'cancelled'
  order by (r.state = 'paid'), r.due_on, r.installment_no;
end $$;

-- Payments for the academy: the approval queue (p_status 'pending') or the receipts book (approved, voided, or null for all).
create function public.fee_payment_list(
  p_academy uuid, p_status text default null, p_from date default null, p_to date default null, p_limit integer default 200, p_offset integer default 0
) returns table (payment_id uuid, fee_id uuid, student_id uuid, student_name text, fee_title text, installment_no integer, installment_of integer, amount_paisa integer,
                 method text, reference text, paid_on date, status text, source text, proof_path text, note text, receipt_no text, reject_reason text,
                 decided_at timestamptz, created_at timestamptz, total_rows bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('pending', 'approved', 'rejected', 'voided') then raise exception 'Unknown payment status' using errcode = '22023'; end if;
  return query
  select x.id, x.fee_id, x.student_id, coalesce(nullif(pr.full_name, ''), 'Student'), f.title, f.installment_no, f.installment_of, x.amount_paisa, x.method, x.reference,
         x.paid_on, x.status, x.source, x.proof_path, x.note, x.receipt_no, x.reject_reason, x.decided_at, x.created_at, count(*) over ()
  from public.fee_payments x
  join public.student_fees f on f.id = x.fee_id
  left join public.profiles pr on pr.id = x.student_id
  where x.academy_id = p_academy and (p_status is null or x.status = p_status)
    and (p_from is null or x.paid_on >= p_from) and (p_to is null or x.paid_on <= p_to)
  order by case when x.status = 'pending' then 0 else 1 end, case when x.status = 'pending' then x.created_at end asc, x.paid_on desc, x.created_at desc
  limit greatest(1, least(coalesce(p_limit, 200), 5000)) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- The headline numbers. Billed uses due dates in the range, collected uses payment dates in the range; owed and overdue are as of today.
create function public.fee_summary(p_academy uuid, p_from date default null, p_to date default null)
returns table (billed_paisa bigint, collected_paisa bigint, outstanding_paisa bigint, overdue_paisa bigint, overdue_students integer, pending_count integer, pending_paisa bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select
    coalesce((select sum(r.net_paisa) from public.fee_rows(p_academy) r where r.state <> 'cancelled' and (p_from is null or r.due_on >= p_from) and (p_to is null or r.due_on <= p_to)), 0)::bigint,
    coalesce((select sum(x.amount_paisa) from public.fee_payments x where x.academy_id = p_academy and x.status = 'approved'
              and (p_from is null or x.paid_on >= p_from) and (p_to is null or x.paid_on <= p_to)), 0)::bigint,
    coalesce((select sum(r.balance_paisa) from public.fee_rows(p_academy) r where r.state in ('due', 'overdue')), 0)::bigint,
    coalesce((select sum(r.balance_paisa) from public.fee_rows(p_academy) r where r.state = 'overdue'), 0)::bigint,
    (select count(distinct r.student_id)::integer from public.fee_rows(p_academy) r where r.state = 'overdue'),
    (select count(*)::integer from public.fee_payments x where x.academy_id = p_academy and x.status = 'pending'),
    coalesce((select sum(x.amount_paisa) from public.fee_payments x where x.academy_id = p_academy and x.status = 'pending'), 0)::bigint;
end $$;

-- Month by month: what fell due and what was collected, for the last p_months months including this one.
create function public.fee_monthly(p_academy uuid, p_months integer default 12)
returns table (month date, billed_paisa bigint, collected_paisa bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_months integer := greatest(1, least(coalesce(p_months, 12), 36));
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select m::date,
         coalesce((select sum(r.net_paisa) from public.fee_rows(p_academy) r where r.state <> 'cancelled' and date_trunc('month', r.due_on) = m), 0)::bigint,
         coalesce((select sum(x.amount_paisa) from public.fee_payments x where x.academy_id = p_academy and x.status = 'approved' and date_trunc('month', x.paid_on) = m), 0)::bigint
  from generate_series(date_trunc('month', public.local_today()::timestamp) - make_interval(months => v_months - 1), date_trunc('month', public.local_today()::timestamp), interval '1 month') m
  order by m;
end $$;

-- Everything a printed receipt needs. The student sees their own; fee staff see the academy's.
create function public.get_receipt(p_payment uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.fee_payments%rowtype; f public.student_fees%rowtype; a public.academies%rowtype; s public.fee_settings%rowtype; v_paid bigint; v_student text; v_by text;
begin
  select * into p from public.fee_payments where id = p_payment;
  if not found or not (p.student_id = auth.uid() or public.is_super_admin() or public.has_scope(p.academy_id, 'fees')) then raise exception 'Receipt not found' using errcode = 'P0002'; end if;
  if p.status not in ('approved', 'voided') then raise exception 'There is no receipt until the academy approves the payment' using errcode = '55000'; end if;
  select * into f from public.student_fees where id = p.fee_id;
  select * into a from public.academies where id = p.academy_id;
  select * into s from public.fee_settings where academy_id = p.academy_id;
  select coalesce(sum(amount_paisa), 0) into v_paid from public.fee_payments where fee_id = p.fee_id and status = 'approved';
  select full_name into v_student from public.profiles where id = p.student_id;
  select full_name into v_by from public.profiles where id = p.decided_by;
  return jsonb_build_object(
    'receipt_no', p.receipt_no, 'status', p.status, 'void_reason', case when p.status = 'voided' then p.reject_reason end,
    'amount_paisa', p.amount_paisa, 'method', p.method, 'reference', p.reference, 'paid_on', p.paid_on, 'issued_at', p.decided_at,
    'student_name', coalesce(nullif(v_student, ''), 'Student'), 'received_by', nullif(v_by, ''),
    'fee_title', f.title, 'installment_no', f.installment_no, 'installment_of', f.installment_of,
    'fee_net_paisa', f.amount_paisa - f.discount_paisa, 'fee_paid_paisa', v_paid, 'fee_balance_paisa', greatest(f.amount_paisa - f.discount_paisa - v_paid, 0),
    'academy_name', a.name, 'academy_slug', a.slug, 'footer', s.receipt_footer);
end $$;

revoke execute on function
  public.save_fee_settings(uuid, text, text, text),
  public.create_fees(uuid, text, integer, date, uuid[], uuid, uuid, integer, text, integer, integer, text),
  public.update_fee(uuid, text, date, integer, text, text), public.cancel_charge(uuid, uuid, text),
  public.record_fee_payment(uuid, integer, text, text, date, text), public.submit_fee_payment(uuid, integer, text, text, text, date, text),
  public.decide_fee_payment(uuid, boolean, text), public.void_fee_payment(uuid, text),
  public.fee_ledger(uuid, text, uuid, uuid, uuid, date, date, integer, integer), public.my_fees(uuid),
  public.fee_payment_list(uuid, text, date, date, integer, integer), public.fee_summary(uuid, date, date), public.fee_monthly(uuid, integer),
  public.get_receipt(uuid)
from public, anon;
grant execute on function
  public.save_fee_settings(uuid, text, text, text),
  public.create_fees(uuid, text, integer, date, uuid[], uuid, uuid, integer, text, integer, integer, text),
  public.update_fee(uuid, text, date, integer, text, text), public.cancel_charge(uuid, uuid, text),
  public.record_fee_payment(uuid, integer, text, text, date, text), public.submit_fee_payment(uuid, integer, text, text, text, date, text),
  public.decide_fee_payment(uuid, boolean, text), public.void_fee_payment(uuid, text),
  public.fee_ledger(uuid, text, uuid, uuid, uuid, date, date, integer, integer), public.my_fees(uuid),
  public.fee_payment_list(uuid, text, date, date, integer, integer), public.fee_summary(uuid, date, date), public.fee_monthly(uuid, integer),
  public.get_receipt(uuid)
to authenticated;

-- ===== 20261119000034_notifications.sql =====
-- Migration 34: notifications and the email queue. Students and staff get an in-app inbox, and the same messages can go out by email
-- under the academy's own name: announcements, class reminders and cancellations, new fees, fee reminders, payment decisions and
-- admission decisions.
--
-- How it works: database events (a new announcement, a payment approved, an admission decided) call notify_users(), which writes the
-- inbox row and, when the person has not switched email off, queues an email in email_outbox. A small server job reads the queue
-- (claim_emails), sends through the email provider, and reports back (finish_email). Reminder jobs (queue_class_reminders,
-- queue_fee_reminders) are meant for a scheduler and can only be run with the service key.
--
-- Messages carry a kind and a few parameters so the app can show them in English, Urdu or Arabic; an English title and body are stored
-- as well, for old clients, plain emails and anything the academy wrote itself (an announcement is shown exactly as written).
-- Clients can only read their own inbox. Everything else goes through functions.

-- Whole rupees without a decimal, otherwise two places: Rs 1,500 or Rs 1,500.50. Used in the English fallback text.
create function public.fmt_rs(p_paisa bigint) returns text language sql immutable set search_path = '' as $$
  select 'Rs ' || case when p_paisa % 100 = 0 then to_char(p_paisa / 100, 'FM999,999,999,990') else to_char(p_paisa / 100.0, 'FM999,999,999,990.00') end;
$$;

alter table public.academy_announcements add column send_email boolean not null default false;
alter table public.class_sessions add column reminder_sent_at timestamptz;

-- A class that moves must be reminded about again.
create function public.class_sessions_reset_reminder() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.starts_at is distinct from old.starts_at then new.reminder_sent_at := null; end if;
  return new;
end $$;
create trigger class_sessions_reset_reminder before update of starts_at on public.class_sessions for each row execute function public.class_sessions_reset_reminder();

-- ----------------------------------------------------------------------------------------------------------------- tables
create table public.notification_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger notification_prefs_touch before update on public.notification_prefs for each row execute function public.touch_updated_at();

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid references public.academies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('announcement', 'class_reminder', 'class_cancelled', 'batch_added', 'fee_new', 'fee_due', 'fee_overdue', 'payment_received',
                                     'payment_rejected', 'payment_voided', 'payment_submitted', 'admission_new', 'admission_decision', 'general')),
  title text not null check (char_length(title) between 2 and 200),
  body text check (body is null or char_length(body) <= 600),
  params jsonb not null default '{}'::jsonb check (jsonb_typeof(params) = 'object'),
  link text check (link is null or (link ~ '^/[A-Za-z0-9]' and char_length(link) <= 300 and link !~ '[\s\\]')),
  dedupe_key text check (dedupe_key is null or char_length(dedupe_key) <= 160),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
create unique index notifications_dedupe_idx on public.notifications (user_id, dedupe_key) where dedupe_key is not null;

create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid references public.academies (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  to_email text not null check (char_length(to_email) <= 254),
  kind text not null,
  subject text not null check (char_length(subject) <= 200),
  body text check (body is null or char_length(body) <= 600),
  params jsonb not null default '{}'::jsonb,
  link text,
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed')),
  attempts integer not null default 0,
  last_error text check (last_error is null or char_length(last_error) <= 500),
  send_after timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index email_outbox_queue_idx on public.email_outbox (send_after) where status in ('queued', 'sending');
create index email_outbox_academy_idx on public.email_outbox (academy_id, created_at desc);

alter table public.notification_prefs enable row level security;
alter table public.notifications enable row level security;
alter table public.email_outbox enable row level security;

create policy notification_prefs_read on public.notification_prefs for select to authenticated using (user_id = auth.uid());
create policy notifications_read on public.notifications for select to authenticated using (user_id = auth.uid());

revoke all on public.notification_prefs, public.notifications, public.email_outbox from anon, authenticated;
grant select on public.notification_prefs, public.notifications to authenticated;

-- ------------------------------------------------------------------------------------------------------- internal helpers
-- The people who may use an area of the dashboard: the owner, full administrators, and helpers given that scope.
create function public.scope_holders(p_academy uuid, p_scope text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct m.user_id), '{}'::uuid[]) from public.memberships m
  where m.academy_id = p_academy and m.status = 'active'
    and (m.role = 'academy_owner' or (m.role = 'academy_admin' and (m.scopes is null or p_scope = any (m.scopes))));
$$;

-- Write an inbox row for each person (skipping any who already have this dedupe key) and queue an email for those who want one.
-- Returns how many were newly notified.
create function public.notify_users(
  p_academy uuid, p_users uuid[], p_kind text, p_title text, p_body text default null, p_params jsonb default '{}'::jsonb, p_link text default null,
  p_dedupe text default null, p_email boolean default true
) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if p_users is null or cardinality(p_users) = 0 then return 0; end if;
  with fresh as (
    insert into public.notifications (academy_id, user_id, kind, title, body, params, link, dedupe_key)
    select p_academy, u, p_kind, left(p_title, 200), left(p_body, 600), coalesce(p_params, '{}'::jsonb), p_link, p_dedupe
    from (select distinct unnest(p_users) as u) x
    where exists (select 1 from auth.users au where au.id = x.u)
    on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing
    returning user_id
  ), queued as (
    insert into public.email_outbox (academy_id, user_id, to_email, kind, subject, body, params, link)
    select p_academy, f.user_id, au.email, p_kind, left(p_title, 200), left(p_body, 600), coalesce(p_params, '{}'::jsonb), p_link
    from fresh f
    join auth.users au on au.id = f.user_id
    left join public.notification_prefs np on np.user_id = f.user_id
    where p_email and au.email is not null and coalesce(np.email_enabled, true)
    returning 1
  )
  select count(*) into v_count from fresh;
  return v_count;
end $$;

revoke all on function public.fmt_rs(bigint), public.scope_holders(uuid, text), public.class_sessions_reset_reminder() from public, anon, authenticated;
revoke all on function public.notify_users(uuid, uuid[], text, text, text, jsonb, text, text, boolean) from public, anon, authenticated;
grant execute on function public.fmt_rs(bigint) to authenticated;

-- -------------------------------------------------------------------------------------------------------- event triggers
-- A new announcement reaches the students (and teachers) it is written for. Email only when the author ticked the box.
create function public.notify_announcement() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_users uuid[]; v_name text; v_course text;
begin
  select name into v_name from public.academies where id = new.academy_id;
  if new.course_id is null then
    select coalesce(array_agg(distinct m.user_id), '{}') into v_users from public.memberships m
      where m.academy_id = new.academy_id and m.status = 'active' and m.role in ('student', 'instructor');
  else
    select title into v_course from public.courses where id = new.course_id;
    select coalesce(array_agg(distinct e.user_id), '{}') into v_users from public.enrollments e
      where e.course_id = new.course_id and e.status = 'active';
  end if;
  v_users := array_remove(v_users, new.created_by);
  perform public.notify_users(new.academy_id, v_users, 'announcement', new.title, left(new.body, 300),
    jsonb_build_object('academy', v_name, 'course', v_course), '/learn/notifications', 'announcement:' || new.id, new.send_email);
  return new;
end $$;
create trigger academy_announcements_notify after insert on public.academy_announcements for each row execute function public.notify_announcement();

-- A student is added to a batch.
create function public.notify_batch_added() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_batch text;
begin
  if new.status <> 'active' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'active' then return new; end if;
  select name into v_batch from public.academy_batches where id = new.batch_id;
  perform public.notify_users(new.academy_id, array[new.student_id], 'batch_added', 'You were added to ' || v_batch, null,
    jsonb_build_object('batch', v_batch), '/learn/classes', 'batch-added:' || new.batch_id || ':' || new.student_id || ':' || to_char(now(), 'YYYYMMDD'), true);
  return new;
end $$;
create trigger batch_students_notify after insert or update of status on public.batch_students for each row execute function public.notify_batch_added();

-- A class is cancelled.
create function public.notify_class_cancelled() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_batch public.academy_batches%rowtype; v_users uuid[];
begin
  if new.status <> 'cancelled' or old.status = 'cancelled' then return new; end if;
  select * into v_batch from public.academy_batches where id = new.batch_id;
  select coalesce(array_agg(bs.student_id), '{}') into v_users from public.batch_students bs where bs.batch_id = new.batch_id and bs.status = 'active';
  perform public.notify_users(new.academy_id, v_users, 'class_cancelled', 'Class cancelled: ' || new.title,
    to_char(new.starts_at at time zone 'Asia/Karachi', 'FMDy, FMDD Mon, FMHH12:MI AM') || ' (' || v_batch.name || ')',
    jsonb_build_object('batch', v_batch.name, 'title', new.title, 'starts_at', new.starts_at), '/learn/classes', 'class-cancelled:' || new.id, true);
  return new;
end $$;
create trigger class_sessions_notify_cancel after update of status on public.class_sessions for each row execute function public.notify_class_cancelled();

-- A fee is charged: tell the student once per charge (the first instalment carries the message).
create function public.notify_fee_new() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_users(new.academy_id, array[new.student_id], 'fee_new', 'New fee: ' || new.title,
    public.fmt_rs(new.amount_paisa - new.discount_paisa) || ' due ' || to_char(new.due_on, 'FMDD Mon YYYY') ||
      case when new.installment_of > 1 then ' (' || new.installment_of || ' instalments)' else '' end,
    jsonb_build_object('title', new.title, 'amount_paisa', new.amount_paisa - new.discount_paisa, 'due_on', new.due_on, 'installments', new.installment_of),
    '/learn/fees', 'fee-new:' || new.charge_id || ':' || new.student_id, true);
  return new;
end $$;
create trigger student_fees_notify after insert on public.student_fees for each row when (new.installment_no = 1) execute function public.notify_fee_new();

-- Payments: staff hear about a proof waiting for approval; the student hears the outcome.
create function public.notify_fee_payment() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_title text; v_slug text; v_student text;
begin
  select f.title into v_title from public.student_fees f where f.id = new.fee_id;
  select slug into v_slug from public.academies where id = new.academy_id;
  if tg_op = 'INSERT' then
    if new.status = 'pending' then
      select coalesce(nullif(full_name, ''), 'A student') into v_student from public.profiles where id = new.student_id;
      perform public.notify_users(new.academy_id, array_remove(public.scope_holders(new.academy_id, 'fees'), new.student_id), 'payment_submitted',
        v_student || ' sent a payment of ' || public.fmt_rs(new.amount_paisa), v_title,
        jsonb_build_object('student', v_student, 'title', v_title, 'amount_paisa', new.amount_paisa), '/academy/' || v_slug || '/fees', 'payment-submitted:' || new.id, false);
    elsif new.status = 'approved' then
      perform public.notify_users(new.academy_id, array[new.student_id], 'payment_received', 'Payment received: ' || public.fmt_rs(new.amount_paisa), v_title || ' (receipt ' || new.receipt_no || ')',
        jsonb_build_object('title', v_title, 'amount_paisa', new.amount_paisa, 'receipt_no', new.receipt_no), '/learn/fees', 'payment-received:' || new.id, true);
    end if;
  elsif new.status is distinct from old.status then
    if old.status = 'pending' and new.status = 'approved' then
      perform public.notify_users(new.academy_id, array[new.student_id], 'payment_received', 'Payment received: ' || public.fmt_rs(new.amount_paisa), v_title || ' (receipt ' || new.receipt_no || ')',
        jsonb_build_object('title', v_title, 'amount_paisa', new.amount_paisa, 'receipt_no', new.receipt_no), '/learn/fees', 'payment-received:' || new.id, true);
    elsif old.status = 'pending' and new.status = 'rejected' and new.reject_reason is distinct from 'The fee was cancelled' then
      perform public.notify_users(new.academy_id, array[new.student_id], 'payment_rejected', 'Payment not accepted: ' || public.fmt_rs(new.amount_paisa), new.reject_reason,
        jsonb_build_object('title', v_title, 'amount_paisa', new.amount_paisa, 'reason', new.reject_reason), '/learn/fees', 'payment-rejected:' || new.id, true);
    elsif old.status = 'approved' and new.status = 'voided' then
      perform public.notify_users(new.academy_id, array[new.student_id], 'payment_voided', 'A payment was cancelled: ' || public.fmt_rs(new.amount_paisa), new.reject_reason,
        jsonb_build_object('title', v_title, 'amount_paisa', new.amount_paisa, 'receipt_no', new.receipt_no, 'reason', new.reject_reason), '/learn/fees', 'payment-voided:' || new.id, true);
    end if;
  end if;
  return new;
end $$;
create trigger fee_payments_notify after insert or update of status on public.fee_payments for each row execute function public.notify_fee_payment();

-- Admissions: staff hear about a new enquiry; the applicant hears the decision.
create function public.notify_admission() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_slug text; v_course text;
begin
  select slug into v_slug from public.academies where id = new.academy_id;
  select title into v_course from public.courses where id = new.course_id;
  if tg_op = 'INSERT' then
    perform public.notify_users(new.academy_id, array_remove(public.scope_holders(new.academy_id, 'admissions'), new.user_id), 'admission_new',
      'New admission request from ' || new.full_name, v_course, jsonb_build_object('name', new.full_name, 'course', v_course),
      '/academy/' || v_slug || '/admissions', 'admission-new:' || new.id, false);
  elsif new.status is distinct from old.status and new.status in ('contacted', 'approved', 'rejected') then
    perform public.notify_users(new.academy_id, array[new.user_id], 'admission_decision',
      case new.status when 'approved' then 'Your admission was approved' when 'rejected' then 'Your admission request was not accepted' else 'The academy will contact you' end,
      coalesce(v_course, 'General enquiry'), jsonb_build_object('status', new.status, 'course', v_course),
      case new.status when 'approved' then '/learn' else '/learn/notifications' end, 'admission-' || new.status || ':' || new.id, true);
  end if;
  return new;
end $$;
create trigger admissions_notify after insert or update of status on public.admissions for each row execute function public.notify_admission();

revoke all on function public.notify_announcement(), public.notify_batch_added(), public.notify_class_cancelled(), public.notify_fee_new(),
  public.notify_fee_payment(), public.notify_admission() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------- the inbox
create function public.my_notifications(p_limit integer default 30, p_before timestamptz default null)
returns table (id uuid, academy_id uuid, academy_name text, academy_slug text, kind text, title text, body text, params jsonb, link text, created_at timestamptz, read_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return query
  select n.id, n.academy_id, a.name, a.slug, n.kind, n.title, n.body, n.params, n.link, n.created_at, n.read_at
  from public.notifications n left join public.academies a on a.id = n.academy_id
  where n.user_id = auth.uid() and (p_before is null or n.created_at < p_before)
  order by n.created_at desc, n.id
  limit greatest(1, least(coalesce(p_limit, 30), 100));
end $$;

create function public.my_unread_count(p_academy uuid default null) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.notifications n where n.user_id = auth.uid() and n.read_at is null and (p_academy is null or n.academy_id = p_academy);
$$;

-- p_ids null = mark everything read. Only ever touches the caller's own rows.
create function public.mark_notifications_read(p_ids uuid[] default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  with u as (update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids)) returning 1)
  select count(*) into v_count from u;
  return v_count;
end $$;

create function public.set_email_notifications(p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if p_enabled is null then raise exception 'Choose on or off' using errcode = '22023'; end if;
  insert into public.notification_prefs (user_id, email_enabled) values (auth.uid(), p_enabled)
  on conflict (user_id) do update set email_enabled = excluded.email_enabled;
end $$;

-- ---------------------------------------------------------------------------------------------------- email queue (academy side)
-- What staff see on the notifications page: how many emails are waiting, sent and failed, without anyone's address.
create function public.email_queue_status(p_academy uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return coalesce((select jsonb_build_object(
      'queued', count(*) filter (where status in ('queued', 'sending')), 'sent', count(*) filter (where status = 'sent'), 'failed', count(*) filter (where status = 'failed'),
      'last_error', (select o2.last_error from public.email_outbox o2 where o2.academy_id = p_academy and o2.status = 'failed' order by o2.created_at desc limit 1))
    from public.email_outbox o where o.academy_id = p_academy and o.created_at > now() - interval '30 days'), '{}'::jsonb);
end $$;

-- Give failed emails another go (for example after fixing the email settings).
create function public.retry_failed_emails(p_academy uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  with u as (update public.email_outbox set status = 'queued', attempts = 0, send_after = now(), last_error = null
             where academy_id = p_academy and status = 'failed' and created_at > now() - interval '7 days' returning 1)
  select count(*) into v_count from u;
  return v_count;
end $$;

-- Staff announcement helper for the dashboard: how many people an announcement would reach.
create function public.announcement_reach(p_academy uuid, p_course uuid default null) returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.is_academy_teacher(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_course is null then
    return (select count(distinct m.user_id)::integer from public.memberships m where m.academy_id = p_academy and m.status = 'active' and m.role in ('student', 'instructor'));
  end if;
  return (select count(distinct e.user_id)::integer from public.enrollments e join public.courses c on c.id = e.course_id
          where e.course_id = p_course and c.academy_id = p_academy and e.status = 'active');
end $$;

-- ------------------------------------------------------------------------------------------------ scheduled jobs (service key only)
-- Remind students and the teacher about classes starting in the next p_hours hours. Safe to run as often as you like.
create function public.queue_class_reminders(p_hours integer default 24) returns integer
language plpgsql security definer set search_path = '' as $$
declare s record; v_users uuid[]; v_total integer := 0; v_when text;
begin
  for s in
    select cs.id, cs.academy_id, cs.title, cs.starts_at, cs.join_url, b.name as batch_name, b.teacher_id, b.id as batch_id
    from public.class_sessions cs join public.academy_batches b on b.id = cs.batch_id join public.academies a on a.id = cs.academy_id
    where cs.status = 'scheduled' and cs.reminder_sent_at is null and a.status = 'active'
      and cs.starts_at > now() and cs.starts_at <= now() + make_interval(hours => greatest(1, least(coalesce(p_hours, 24), 72)))
    order by cs.starts_at limit 500
  loop
    select coalesce(array_agg(bs.student_id), '{}') into v_users from public.batch_students bs where bs.batch_id = s.batch_id and bs.status = 'active';
    if s.teacher_id is not null then v_users := v_users || s.teacher_id; end if;
    v_when := to_char(s.starts_at at time zone 'Asia/Karachi', 'FMDy, FMDD Mon, FMHH12:MI AM');
    v_total := v_total + public.notify_users(s.academy_id, v_users, 'class_reminder', 'Class: ' || s.title || ' at ' || v_when, s.batch_name,
      jsonb_build_object('batch', s.batch_name, 'title', s.title, 'starts_at', s.starts_at, 'join_url', s.join_url), '/learn/classes',
      'class-reminder:' || s.id || ':' || extract(epoch from s.starts_at)::bigint, true);
    update public.class_sessions set reminder_sent_at = now() where id = s.id;
  end loop;
  return v_total;
end $$;

-- Remind students about fees due within p_days days (once per fee) and fees already overdue (once a week).
create function public.queue_fee_reminders(p_days integer default 3) returns integer
language plpgsql security definer set search_path = '' as $$
declare a record; r record; v_total integer := 0; v_days integer := greatest(0, least(coalesce(p_days, 3), 14)); v_week text := to_char(public.local_today(), 'IYYY-IW');
begin
  for a in select distinct f.academy_id from public.student_fees f join public.academies ac on ac.id = f.academy_id where f.cancelled_at is null and ac.status = 'active' loop
    for r in
      select * from public.fee_rows(a.academy_id) x
      where x.state in ('due', 'overdue') and x.balance_paisa > 0 and (x.state = 'overdue' or x.due_on <= public.local_today() + v_days)
      limit 2000
    loop
      v_total := v_total + public.notify_users(a.academy_id, array[r.student_id], case r.state when 'overdue' then 'fee_overdue' else 'fee_due' end,
        case r.state when 'overdue' then 'Overdue: ' else 'Due soon: ' end || r.title || ' (' || public.fmt_rs(r.balance_paisa) || ')',
        'Due ' || to_char(r.due_on, 'FMDD Mon YYYY') || case when r.installment_of > 1 then ', instalment ' || r.installment_no || ' of ' || r.installment_of else '' end,
        jsonb_build_object('title', r.title, 'balance_paisa', r.balance_paisa, 'due_on', r.due_on, 'installment_no', r.installment_no, 'installment_of', r.installment_of),
        '/learn/fees', case r.state when 'overdue' then 'fee-overdue:' || r.fee_id || ':' || v_week else 'fee-due:' || r.fee_id end, true);
    end loop;
  end loop;
  return v_total;
end $$;

-- The mailer takes a batch of waiting emails. A row stuck "sending" for ten minutes (the job died) is taken again.
create function public.claim_emails(p_limit integer default 25)
returns table (id uuid, academy_id uuid, academy_name text, academy_slug text, academy_logo text, academy_color text, academy_contact text, user_id uuid, locale text, to_email text,
               kind text, subject text, body text, params jsonb, link text, attempts integer)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with picked as (
    select o.id from public.email_outbox o
    where (o.status = 'queued' and o.send_after <= now()) or (o.status = 'sending' and o.claimed_at < now() - interval '10 minutes')
    order by o.send_after, o.created_at limit greatest(1, least(coalesce(p_limit, 25), 100)) for update skip locked
  ), marked as (
    update public.email_outbox e set status = 'sending', claimed_at = now(), attempts = e.attempts + 1 from picked p where e.id = p.id returning e.*
  )
  select m.id, m.academy_id, a.name, a.slug, a.logo_url, a.brand_color, a.contact_email, m.user_id, coalesce(pr.preferred_locale, 'en-pk'), m.to_email,
         m.kind, m.subject, m.body, m.params, m.link, m.attempts
  from marked m left join public.academies a on a.id = m.academy_id left join public.profiles pr on pr.id = m.user_id;
end $$;

-- The mailer reports back. A failure is tried again later (10 minutes, then 1 hour, then 6 hours) and given up after four attempts.
create function public.finish_email(p_id uuid, p_ok boolean, p_error text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.email_outbox%rowtype;
begin
  select * into e from public.email_outbox where id = p_id for update;
  if not found then return; end if;
  if p_ok then
    update public.email_outbox set status = 'sent', sent_at = now(), last_error = null where id = p_id;
  elsif e.attempts >= 4 then
    update public.email_outbox set status = 'failed', last_error = left(p_error, 500) where id = p_id;
  else
    update public.email_outbox set status = 'queued', last_error = left(p_error, 500),
      send_after = now() + case e.attempts when 1 then interval '10 minutes' when 2 then interval '1 hour' else interval '6 hours' end where id = p_id;
  end if;
end $$;

-- Housekeeping: drop sent mail and read notifications after a while.
create function public.prune_notifications() returns integer
language plpgsql security definer set search_path = '' as $$
declare a integer; b integer;
begin
  with d as (delete from public.email_outbox where status in ('sent', 'failed') and created_at < now() - interval '60 days' returning 1) select count(*) into a from d;
  with d as (delete from public.notifications where created_at < now() - interval '180 days' returning 1) select count(*) into b from d;
  return a + b;
end $$;

-- ---------------------------------------------------------------------------------------------------------------- grants
revoke execute on function
  public.my_notifications(integer, timestamptz), public.my_unread_count(uuid), public.mark_notifications_read(uuid[]), public.set_email_notifications(boolean),
  public.email_queue_status(uuid), public.retry_failed_emails(uuid), public.announcement_reach(uuid, uuid),
  public.queue_class_reminders(integer), public.queue_fee_reminders(integer), public.claim_emails(integer), public.finish_email(uuid, boolean, text), public.prune_notifications()
from public, anon, authenticated;
grant execute on function
  public.my_notifications(integer, timestamptz), public.my_unread_count(uuid), public.mark_notifications_read(uuid[]), public.set_email_notifications(boolean),
  public.email_queue_status(uuid), public.retry_failed_emails(uuid), public.announcement_reach(uuid, uuid)
to authenticated;
grant execute on function
  public.queue_class_reminders(integer), public.queue_fee_reminders(integer), public.claim_emails(integer), public.finish_email(uuid, boolean, text), public.prune_notifications()
to service_role;
grant select, update, delete, insert on public.email_outbox, public.notifications to service_role;

-- ===== 20261119000035_branding_domains_templates.sql =====
-- Migration 35: what makes an academy's site feel like its own.
-- Additive: new tables, new columns, new functions. Nothing is dropped and no data is changed (except two plan rows, see 1).
--
--   1. Plans: a "custom_domain" feature flag. Growth and Scale have it; Starter does not. The platform owner can change this in Admin.
--   2. Installable app: a short home-screen name per academy (the icon and colours come from the logo and brand colour already stored).
--   3. Certificates: a design per academy (layout, language, heading, up to two signers with signature images, a seal, a footer line),
--      and certificate_print(), the public read the print page uses (name, course, academy, date and the design, only for a live code).
--   4. Own web address: one hostname per academy, with the DNS record the academy must add, and the state of the check. The DNS lookup
--      and the HTTPS certificate happen outside the database, so the state is written only by the service key or a platform admin
--      (record_domain_state). resolve_domain() is what the web server asks to turn a hostname into an academy.
--   5. Syllabus templates: create_course_from_outline() makes a draft course with its modules and lessons in one step. The template
--      text lives in the app (so it is translated like the rest of the site); the database only checks and stores what it is given.
--
-- Clients only read the new tables. Writes go through the functions below.

-- ------------------------------------------------------------------ 1. plan feature flag
alter table public.academy_plans add column custom_domain boolean not null default false;
update public.academy_plans set custom_domain = true where code in ('growth', 'scale');

-- ------------------------------------------------------------------ 2. installable app
alter table public.academies add column app_short_name text check (app_short_name is null or char_length(app_short_name) between 2 and 14);

-- ------------------------------------------------------------------ 3. certificate design
create table public.certificate_designs (
  academy_id uuid primary key references public.academies (id) on delete cascade,
  layout text not null default 'classic' check (layout in ('classic', 'formal', 'minimal')),
  language text check (language is null or language in ('en-pk', 'ur-pk', 'ar')),
  heading text check (heading is null or char_length(heading) between 3 and 80),
  statement text check (statement is null or char_length(statement) between 3 and 300),
  signer_name text check (signer_name is null or char_length(signer_name) between 2 and 80),
  signer_title text check (signer_title is null or char_length(signer_title) between 2 and 80),
  signature_url text check (public.is_https_link(signature_url)),
  second_signer_name text check (second_signer_name is null or char_length(second_signer_name) between 2 and 80),
  second_signer_title text check (second_signer_title is null or char_length(second_signer_title) between 2 and 80),
  second_signature_url text check (public.is_https_link(second_signature_url)),
  seal_url text check (public.is_https_link(seal_url)),
  show_seal boolean not null default true,
  footer_note text check (footer_note is null or char_length(footer_note) between 3 and 200),
  updated_at timestamptz not null default now()
);
create trigger certificate_designs_touch before update on public.certificate_designs for each row execute function public.touch_updated_at();

alter table public.certificate_designs enable row level security;
create policy certificate_designs_read on public.certificate_designs for select to authenticated
  using (public.is_super_admin() or public.is_academy_staff(academy_id));
revoke all on public.certificate_designs from anon, authenticated;
grant select on public.certificate_designs to authenticated;

create function public.save_certificate_design(
  p_academy uuid, p_layout text, p_language text, p_heading text, p_statement text,
  p_signer_name text, p_signer_title text, p_signature_url text,
  p_second_signer_name text, p_second_signer_title text, p_second_signature_url text,
  p_seal_url text, p_show_seal boolean, p_footer_note text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_layout text := coalesce(nullif(btrim(coalesce(p_layout, '')), ''), 'classic');
  v_language text := nullif(btrim(coalesce(p_language, '')), '');
  v_heading text := nullif(btrim(coalesce(p_heading, '')), '');
  v_statement text := nullif(btrim(coalesce(p_statement, '')), '');
  v_signer text := nullif(btrim(coalesce(p_signer_name, '')), '');
  v_signer_title text := nullif(btrim(coalesce(p_signer_title, '')), '');
  v_signature text := nullif(btrim(coalesce(p_signature_url, '')), '');
  v_second text := nullif(btrim(coalesce(p_second_signer_name, '')), '');
  v_second_title text := nullif(btrim(coalesce(p_second_signer_title, '')), '');
  v_second_signature text := nullif(btrim(coalesce(p_second_signature_url, '')), '');
  v_seal text := nullif(btrim(coalesce(p_seal_url, '')), '');
  v_footer text := nullif(btrim(coalesce(p_footer_note, '')), '');
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then
    raise exception 'Only the owner or an admin can design the certificate' using errcode = '42501';
  end if;
  if v_layout not in ('classic', 'formal', 'minimal') then raise exception 'Choose one of the three layouts' using errcode = '22023'; end if;
  if v_language is not null and v_language not in ('en-pk', 'ur-pk', 'ar') then raise exception 'Choose English, Urdu or Arabic' using errcode = '22023'; end if;
  if v_heading is not null and char_length(v_heading) not between 3 and 80 then raise exception 'The heading must be 3 to 80 characters' using errcode = '22023'; end if;
  if v_statement is not null and char_length(v_statement) not between 3 and 300 then raise exception 'The wording under the name can be up to 300 characters' using errcode = '22023'; end if;
  if v_signer is not null and char_length(v_signer) not between 2 and 80 then raise exception 'The signer''s name must be 2 to 80 characters' using errcode = '22023'; end if;
  if v_signer_title is not null and char_length(v_signer_title) not between 2 and 80 then raise exception 'The signer''s title must be 2 to 80 characters' using errcode = '22023'; end if;
  if v_second is not null and char_length(v_second) not between 2 and 80 then raise exception 'The second signer''s name must be 2 to 80 characters' using errcode = '22023'; end if;
  if v_second_title is not null and char_length(v_second_title) not between 2 and 80 then raise exception 'The second signer''s title must be 2 to 80 characters' using errcode = '22023'; end if;
  if v_footer is not null and char_length(v_footer) not between 3 and 200 then raise exception 'The line at the bottom can be up to 200 characters' using errcode = '22023'; end if;
  if v_second is not null and v_signer is null then raise exception 'Add the first signer before a second one' using errcode = '22023'; end if;
  if (v_signature is not null and not public.is_https_link(v_signature)) or (v_second_signature is not null and not public.is_https_link(v_second_signature))
     or (v_seal is not null and not public.is_https_link(v_seal)) then
    raise exception 'A signature or seal image must be a secure (https) link' using errcode = '22023';
  end if;
  if not exists (select 1 from public.academies where id = p_academy and deleted_at is null) then raise exception 'Academy not found' using errcode = 'P0002'; end if;

  insert into public.certificate_designs as d (academy_id, layout, language, heading, statement, signer_name, signer_title, signature_url,
    second_signer_name, second_signer_title, second_signature_url, seal_url, show_seal, footer_note)
  values (p_academy, v_layout, v_language, v_heading, v_statement, v_signer, v_signer_title, v_signature,
    v_second, v_second_title, v_second_signature, v_seal, coalesce(p_show_seal, true), v_footer)
  on conflict (academy_id) do update set layout = excluded.layout, language = excluded.language, heading = excluded.heading,
    statement = excluded.statement, signer_name = excluded.signer_name, signer_title = excluded.signer_title, signature_url = excluded.signature_url,
    second_signer_name = excluded.second_signer_name, second_signer_title = excluded.second_signer_title, second_signature_url = excluded.second_signature_url,
    seal_url = excluded.seal_url, show_seal = excluded.show_seal, footer_note = excluded.footer_note;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'certificate_design.saved', 'academy', p_academy::text, jsonb_build_object('layout', v_layout, 'language', v_language));
end $$;

-- What the print page needs, for one live certificate: the printed facts, the academy's look and its design. Anyone holding the
-- code can read it (the code is the proof, as with verify_certificate); a revoked or unknown code returns null.
create function public.certificate_print(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'code', c.code, 'name', c.recipient_name, 'course', c.course_title, 'academy', c.academy_name, 'issued_at', c.issued_at,
    'academy_slug', a.slug, 'logo_url', a.logo_url, 'brand_color', a.brand_color, 'accent_color', a.accent_color,
    'city', a.city, 'hide_platform_brand', a.hide_platform_brand,
    'design', jsonb_build_object(
      'layout', coalesce(d.layout, 'classic'), 'language', d.language, 'heading', d.heading, 'statement', d.statement,
      'signer_name', d.signer_name, 'signer_title', d.signer_title, 'signature_url', d.signature_url,
      'second_signer_name', d.second_signer_name, 'second_signer_title', d.second_signer_title, 'second_signature_url', d.second_signature_url,
      'seal_url', d.seal_url, 'show_seal', coalesce(d.show_seal, true), 'footer_note', d.footer_note))
  from public.certificates c
  join public.academies a on a.id = c.academy_id
  left join public.certificate_designs d on d.academy_id = c.academy_id
  where c.code = upper(btrim(coalesce(p_code, ''))) and c.revoked_at is null;
$$;

-- ------------------------------------------------------------------ 4. own web address
create table public.academy_domains (
  academy_id uuid primary key references public.academies (id) on delete cascade,
  hostname text not null unique check (
    char_length(hostname) <= 253
    and hostname ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,23}[a-z0-9]$'),
  verify_token text not null check (verify_token ~ '^ilm-verify-[0-9a-f]{32}$'),
  status text not null default 'pending' check (status in ('pending', 'verified', 'active', 'failed')),
  last_error text check (last_error is null or char_length(last_error) <= 300),
  checked_at timestamptz,
  verified_at timestamptz,
  activated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger academy_domains_touch before update on public.academy_domains for each row execute function public.touch_updated_at();

alter table public.academy_domains enable row level security;
create policy academy_domains_read on public.academy_domains for select to authenticated
  using (public.is_super_admin() or public.is_academy_staff(academy_id));
revoke all on public.academy_domains from anon, authenticated;
grant select on public.academy_domains to authenticated;

-- Connect (or change) the academy's own address. Returns what to add in DNS. Asking again for the same address changes nothing.
create function public.set_custom_domain(p_academy uuid, p_hostname text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_host text := lower(btrim(coalesce(p_hostname, '')));
  v_status public.academy_status; v_allowed boolean; v_row public.academy_domains%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then
    raise exception 'Only the owner or an admin can change the web address' using errcode = '42501';
  end if;
  v_host := regexp_replace(v_host, '\.$', '');
  if v_host !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,23}[a-z0-9]$' or char_length(v_host) > 253 then
    raise exception 'Enter only the address, for example learn.youracademy.com (no https:// and no slash)' using errcode = '22023';
  end if;
  select a.status into v_status from public.academies a where a.id = p_academy and a.deleted_at is null;
  if not found then raise exception 'Academy not found' using errcode = 'P0002'; end if;
  if v_status <> 'active' and not public.is_super_admin() then
    raise exception 'Your own web address can be connected once your academy is approved' using errcode = '55000';
  end if;
  if not public.is_super_admin() then
    select p.custom_domain into v_allowed from public.academy_subscriptions s join public.academy_plans p on p.id = s.plan_id where s.academy_id = p_academy;
    if not coalesce(v_allowed, false) then raise exception 'Your plan does not include your own web address. Upgrade your plan to use it.' using errcode = '53400'; end if;
  end if;
  if exists (select 1 from public.academy_domains d where d.hostname = v_host and d.academy_id <> p_academy) then
    raise exception 'That address is already connected to another academy' using errcode = '23505';
  end if;

  select * into v_row from public.academy_domains d where d.academy_id = p_academy;
  if not found or v_row.hostname <> v_host then
    insert into public.academy_domains as d (academy_id, hostname, verify_token)
    values (p_academy, v_host, 'ilm-verify-' || replace(gen_random_uuid()::text, '-', ''))
    on conflict (academy_id) do update set hostname = excluded.hostname, verify_token = excluded.verify_token, status = 'pending', last_error = null,
      checked_at = null, verified_at = null, activated_at = null
    returning * into v_row;
    insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
    values (auth.uid(), p_academy, 'domain.set', 'academy', p_academy::text, jsonb_build_object('hostname', v_host));
  end if;
  return jsonb_build_object('hostname', v_row.hostname, 'status', v_row.status, 'verify_token', v_row.verify_token,
    'txt_name', '_ilm-verify.' || v_row.hostname, 'txt_value', v_row.verify_token);
end $$;

create function public.remove_custom_domain(p_academy uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_host text;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then
    raise exception 'Only the owner or an admin can change the web address' using errcode = '42501';
  end if;
  delete from public.academy_domains d where d.academy_id = p_academy returning d.hostname into v_host;
  if v_host is not null then
    insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
    values (auth.uid(), p_academy, 'domain.removed', 'academy', p_academy::text, jsonb_build_object('hostname', v_host));
  end if;
end $$;

-- Written after the DNS check and the HTTPS certificate, by the service key (or a platform administrator doing it by hand).
create function public.record_domain_state(p_academy uuid, p_status text, p_error text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not public.is_super_admin() then raise exception 'Only the platform can change the state of a web address' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('pending', 'verified', 'active', 'failed') then raise exception 'Unknown state' using errcode = '22023'; end if;
  update public.academy_domains d set status = p_status, last_error = nullif(left(btrim(coalesce(p_error, '')), 300), ''), checked_at = now(),
    verified_at = case when p_status in ('verified', 'active') then coalesce(d.verified_at, now()) else null end,
    activated_at = case when p_status = 'active' then coalesce(d.activated_at, now()) else null end
  where d.academy_id = p_academy;
  if not found then raise exception 'This academy has no web address connected' using errcode = 'P0002'; end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'domain.' || p_status, 'academy', p_academy::text, '{}'::jsonb);
end $$;

-- hostname -> academy slug, only for an address that is live and an academy that is open. Asked on every request, so it is cheap.
create function public.resolve_domain(p_hostname text) returns text
language sql stable security definer set search_path = '' as $$
  select a.slug from public.academy_domains d join public.academies a on a.id = d.academy_id
  where d.hostname = lower(btrim(coalesce(p_hostname, ''))) and d.status = 'active' and a.status = 'active' and a.deleted_at is null;
$$;

-- slug -> the academy's live own address, if it has one (for links and the canonical address).
create function public.academy_domain(p_slug text) returns text
language sql stable security definer set search_path = '' as $$
  select d.hostname from public.academy_domains d join public.academies a on a.id = d.academy_id
  where a.slug = lower(btrim(coalesce(p_slug, ''))) and d.status = 'active' and a.status = 'active' and a.deleted_at is null;
$$;

-- ------------------------------------------------------------------ 5. syllabus templates
-- p_outline: [{"title": "Module", "lessons": ["Lesson", ...]}, ...]
create function public.create_course_from_outline(p_academy uuid, p_title text, p_slug text, p_summary text, p_outline jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_title text := btrim(coalesce(p_title, ''));
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_summary text := nullif(btrim(coalesce(p_summary, '')), '');
  v_course uuid; v_module uuid; m jsonb; l jsonb; v_mi integer := 0; v_li integer; v_lessons integer := 0;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then
    raise exception 'Only the owner or an admin can create a course' using errcode = '42501';
  end if;
  if not exists (select 1 from public.academies a where a.id = p_academy and a.deleted_at is null) then raise exception 'Academy not found' using errcode = 'P0002'; end if;
  if char_length(v_title) not between 3 and 160 then raise exception 'The course title must be 3 to 160 characters' using errcode = '22023'; end if;
  if v_slug !~ '^[a-z0-9]([a-z0-9-]{1,58})[a-z0-9]$' then raise exception 'The web address can use lowercase letters, numbers and hyphens (3 to 60 characters)' using errcode = '22023'; end if;
  if v_summary is not null and char_length(v_summary) > 300 then raise exception 'The summary can be up to 300 characters' using errcode = '22023'; end if;
  if p_outline is null or jsonb_typeof(p_outline) <> 'array' or jsonb_array_length(p_outline) not between 1 and 40 then
    raise exception 'A template needs between 1 and 40 modules' using errcode = '22023';
  end if;
  -- Check the whole outline before writing anything.
  for m in select * from jsonb_array_elements(p_outline) loop
    if jsonb_typeof(m) <> 'object' or jsonb_typeof(m -> 'title') <> 'string' or char_length(btrim(m ->> 'title')) not between 2 and 160 then
      raise exception 'Every module needs a title of 2 to 160 characters' using errcode = '22023';
    end if;
    if jsonb_typeof(m -> 'lessons') <> 'array' or jsonb_array_length(m -> 'lessons') not between 1 and 60 then
      raise exception 'Every module needs between 1 and 60 lessons' using errcode = '22023';
    end if;
    for l in select * from jsonb_array_elements(m -> 'lessons') loop
      if jsonb_typeof(l) <> 'string' or char_length(btrim(l #>> '{}')) not between 2 and 160 then
        raise exception 'Every lesson needs a title of 2 to 160 characters' using errcode = '22023';
      end if;
      v_lessons := v_lessons + 1;
    end loop;
  end loop;
  if v_lessons > 400 then raise exception 'A template can have up to 400 lessons' using errcode = '22023'; end if;

  begin
    insert into public.courses (academy_id, slug, title, summary, created_by) values (p_academy, v_slug, v_title, v_summary, auth.uid()) returning id into v_course;
  exception when unique_violation then
    raise exception 'You already have a course with that web address' using errcode = '23505';
  end;
  for m in select * from jsonb_array_elements(p_outline) loop
    insert into public.course_modules (course_id, title, position) values (v_course, btrim(m ->> 'title'), v_mi) returning id into v_module;
    v_li := 0;
    for l in select * from jsonb_array_elements(m -> 'lessons') loop
      insert into public.lessons (course_id, module_id, title, position) values (v_course, v_module, btrim(l #>> '{}'), v_li);
      v_li := v_li + 1;
    end loop;
    v_mi := v_mi + 1;
  end loop;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'course.from_template', 'course', v_course::text, jsonb_build_object('modules', v_mi, 'lessons', v_lessons));
  return v_course;
end $$;

-- ------------------------------------------------------------------ privileges
revoke execute on function
  public.save_certificate_design(uuid, text, text, text, text, text, text, text, text, text, text, text, boolean, text),
  public.certificate_print(text), public.set_custom_domain(uuid, text), public.remove_custom_domain(uuid), public.record_domain_state(uuid, text, text),
  public.resolve_domain(text), public.academy_domain(text), public.create_course_from_outline(uuid, text, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function
  public.save_certificate_design(uuid, text, text, text, text, text, text, text, text, text, text, text, boolean, text),
  public.set_custom_domain(uuid, text), public.remove_custom_domain(uuid), public.record_domain_state(uuid, text, text),
  public.create_course_from_outline(uuid, text, text, text, jsonb)
  to authenticated;
grant execute on function public.certificate_print(text), public.resolve_domain(text), public.academy_domain(text) to anon, authenticated;
grant execute on function public.record_domain_state(uuid, text, text), public.resolve_domain(text), public.academy_domain(text), public.certificate_print(text) to service_role;

-- ===== 20261119000036_staff_roles_retrofit.sql =====
-- Migration 36: staff roles, finished. Migration 31 added limited helpers (an accountant, an admissions assistant ...) and the newer
-- features (classes, fees, notifications) already honour them. This migration teaches the older features the same rules:
--
--   * students scope    -> the student list, suspending / reinstating a student, importing students from a spreadsheet;
--   * admissions scope  -> reading and deciding applications;
--   * announcements     -> writing to the whole academy;
--   * any helper        -> the dashboard numbers (counts only) and the activity feed, filtered to what their scope covers.
--
-- It also lets an invitation carry the helper's permissions and title, lets the owner change them later, and adds the student import:
-- people on a spreadsheet who have not signed up yet are remembered by email and join (and are enrolled / put in their batch) the first
-- time they sign in with that confirmed address. Nothing here changes what the owner or a full administrator can do.

-- ---------------------------------------------------------------------------------------------------------- any helper
-- True for the owner and for every administrator, however limited. Used where a page only needs to know "is this person on the team".
create function public.has_staff_access(p_academy uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.academy_id = p_academy and m.user_id = auth.uid() and m.status = 'active' and m.role in ('academy_owner', 'academy_admin')
  );
$$;
revoke all on function public.has_staff_access(uuid) from public;
grant execute on function public.has_staff_access(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------- students
create or replace function public.set_student_status(p_academy uuid, p_user uuid, p_status public.membership_status) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'students')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_status not in ('active', 'suspended', 'removed') then raise exception 'Choose active, suspended or removed' using errcode = '22023'; end if;
  update public.memberships set status = p_status where academy_id = p_academy and user_id = p_user and role = 'student';
  if not found then raise exception 'Student not found' using errcode = 'P0002'; end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'student.' || p_status::text, 'academy', p_academy::text, jsonb_build_object('user_id', p_user));
end $$;

create or replace function public.academy_students(p_academy uuid)
returns table (user_id uuid, full_name text, email text, gender text, country text, phone text, status public.membership_status,
               joined_at timestamptz, course_count integer, lessons_done integer, last_active timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'students')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select m.user_id, p.full_name, u.email::text, p.gender, p.country, m.phone, m.status, m.created_at,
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

-- ---------------------------------------------------------------------------------------------------------- admissions
drop policy admissions_read on public.admissions;
create policy admissions_read on public.admissions for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin() or public.has_scope(academy_id, 'admissions'));

create or replace function public.decide_admission(p_id uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.admissions%rowtype; v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  select * into a from public.admissions where id = p_id for update;
  if not found or not (public.is_super_admin() or public.has_scope(a.academy_id, 'admissions')) then raise exception 'Application not found' using errcode = 'P0002'; end if;
  if p_status not in ('contacted', 'approved', 'rejected') then raise exception 'Choose contacted, approved or rejected' using errcode = '22023'; end if;
  if a.status in ('approved', 'rejected', 'withdrawn') then raise exception 'This application has already been closed' using errcode = '22023'; end if;
  if v_note is not null and char_length(v_note) > 500 then raise exception 'Keep the note under 500 characters' using errcode = '22023'; end if;
  if p_status = 'approved' then
    if exists (select 1 from public.memberships where academy_id = a.academy_id and user_id = a.user_id and role = 'student' and status in ('suspended', 'removed')) then
      raise exception 'This student is suspended. Reinstate them first.' using errcode = '42501';
    end if;
    insert into public.memberships (academy_id, user_id, role, status, phone) values (a.academy_id, a.user_id, 'student', 'active', a.phone)
      on conflict (academy_id, user_id, role) do update set phone = excluded.phone;
    if a.course_id is not null then perform public.enroll_user(a.course_id, a.user_id); end if;
  end if;
  update public.admissions set status = p_status, staff_note = coalesce(v_note, staff_note),
    decided_by = auth.uid(), decided_at = case when p_status = 'contacted' then null else now() end where id = p_id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), a.academy_id, 'admission.' || p_status, 'admission', p_id::text, jsonb_build_object('course_id', a.course_id, 'applicant', a.user_id));
end $$;

-- ---------------------------------------------------------------------------------------------------------- announcements
create or replace function public.announcements_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.academy_id is distinct from old.academy_id or new.course_id is distinct from old.course_id) then
    raise exception 'An announcement cannot move' using errcode = '42501';
  end if;
  if new.course_id is not null and not exists (select 1 from public.courses where id = new.course_id and academy_id = new.academy_id) then
    raise exception 'That course does not belong to this academy' using errcode = '22023';
  end if;
  -- Teachers announce to their courses; the owner, full admins and helpers with the announcements permission address the whole academy.
  if new.course_id is null and not (public.is_super_admin() or public.has_scope(new.academy_id, 'announcements')) then
    raise exception 'Only the owner or an admin can write to the whole academy' using errcode = '42501';
  end if;
  return new;
end $$;

drop policy announcements_read on public.academy_announcements;
drop policy announcements_insert on public.academy_announcements;
drop policy announcements_update on public.academy_announcements;
drop policy announcements_delete on public.academy_announcements;
create policy announcements_read on public.academy_announcements for select to authenticated
  using (public.is_super_admin() or public.is_academy_teacher(academy_id) or public.has_scope(academy_id, 'announcements')
         or (public.is_academy_student(academy_id) and (course_id is null or public.is_enrolled(course_id))));
create policy announcements_insert on public.academy_announcements for insert to authenticated
  with check (created_by = auth.uid() and (public.is_academy_teacher(academy_id) or public.has_scope(academy_id, 'announcements')));
create policy announcements_update on public.academy_announcements for update to authenticated
  using ((public.is_academy_teacher(academy_id) or public.has_scope(academy_id, 'announcements'))
         and (created_by = auth.uid() or public.has_scope(academy_id, 'announcements')))
  with check (public.is_academy_teacher(academy_id) or public.has_scope(academy_id, 'announcements'));
create policy announcements_delete on public.academy_announcements for delete to authenticated
  using ((public.is_academy_teacher(academy_id) or public.has_scope(academy_id, 'announcements'))
         and (created_by = auth.uid() or public.has_scope(academy_id, 'announcements')));

-- ---------------------------------------------------------------------------------------------------------- dashboard numbers
-- Counts are not private, so any helper may see them. Teachers still see them too (as before).
create or replace function public.academy_overview(p_academy uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not (public.is_super_admin() or public.is_academy_teacher(p_academy) or public.has_staff_access(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select jsonb_build_object(
    'students', (select count(*) from public.memberships where academy_id = p_academy and role = 'student' and status = 'active'),
    'students_suspended', (select count(*) from public.memberships where academy_id = p_academy and role = 'student' and status in ('suspended', 'removed')),
    'teachers', (select count(*) from public.memberships where academy_id = p_academy and role = 'instructor' and status = 'active'),
    'courses_published', (select count(*) from public.courses where academy_id = p_academy and deleted_at is null and status = 'published'),
    'courses_draft', (select count(*) from public.courses where academy_id = p_academy and deleted_at is null and status = 'draft'),
    'enrollments', (select count(*) from public.enrollments e join public.courses c on c.id = e.course_id where c.academy_id = p_academy and e.status = 'active'),
    'active_learners_7d', (select count(distinct lp.user_id) from public.lesson_progress lp join public.courses c on c.id = lp.course_id
                           where c.academy_id = p_academy and lp.updated_at > now() - interval '7 days'),
    'lessons_done_30d', (select count(*) from public.lesson_progress lp join public.courses c on c.id = lp.course_id
                         where c.academy_id = p_academy and lp.completed_at > now() - interval '30 days'),
    'certificates', (select count(*) from public.certificates where academy_id = p_academy and revoked_at is null),
    'admissions_new', (select count(*) from public.admissions where academy_id = p_academy and status = 'new'),
    'submissions_waiting', (select count(*) from public.assignment_submissions s join public.courses c on c.id = s.course_id
                            where c.academy_id = p_academy and s.graded_at is null),
    'questions_waiting', (select count(*) from public.lesson_questions q join public.courses c on c.id = q.course_id
                          where c.academy_id = p_academy and q.hidden_at is null
                            and not exists (select 1 from public.lesson_answers a where a.question_id = q.id and a.is_teacher and a.hidden_at is null)),
    'series', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'n', coalesce(x.n, 0)) order by d.day), '[]'::jsonb)
               from (select (current_date - g)::date as day from generate_series(0, 13) g) d
               left join (select e.enrolled_at::date as day, count(*) n from public.enrollments e join public.courses c on c.id = e.course_id
                          where c.academy_id = p_academy and e.enrolled_at > current_date - 14 group by 1) x on x.day = d.day))
  into r;
  return r;
end $$;

-- The activity feed names people and invoices, so each helper sees only the lines their permissions cover.
create or replace function public.academy_activity(p_academy uuid default null, p_limit integer default 40)
returns table (happened_at timestamptz, kind text, academy_id uuid, academy_name text, summary text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 40), 200));
  v_full boolean := false; v_students boolean := false; v_adm boolean := false;
begin
  if p_academy is null then
    if not public.is_super_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
    v_full := true;
  else
    v_full := public.is_super_admin() or public.is_academy_staff(p_academy);
    if not (v_full or public.has_staff_access(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
    v_students := v_full or public.has_scope(p_academy, 'students');
    v_adm := v_full or public.has_scope(p_academy, 'admissions');
  end if;
  v_students := v_students or v_full;
  v_adm := v_adm or v_full;
  return query
  select * from (
    (select e.enrolled_at, 'enrolled'::text, c.academy_id, a.name,
            coalesce(nullif(pr.full_name, ''), 'A student') || ' enrolled in ' || c.title
     from public.enrollments e join public.courses c on c.id = e.course_id join public.academies a on a.id = c.academy_id
     left join public.profiles pr on pr.id = e.user_id
     where v_students and (p_academy is null or c.academy_id = p_academy) order by e.enrolled_at desc limit v_limit)
    union all
    (select m.created_at, 'joined'::text, m.academy_id, a.name, coalesce(nullif(pr.full_name, ''), 'A student') || ' joined the academy'
     from public.memberships m join public.academies a on a.id = m.academy_id left join public.profiles pr on pr.id = m.user_id
     where v_students and m.role = 'student' and (p_academy is null or m.academy_id = p_academy) order by m.created_at desc limit v_limit)
    union all
    (select d.created_at, 'admission'::text, d.academy_id, a.name,
            d.full_name || ' applied' || coalesce(' for ' || c.title, ' to the academy')
     from public.admissions d join public.academies a on a.id = d.academy_id left join public.courses c on c.id = d.course_id
     where v_adm and (p_academy is null or d.academy_id = p_academy) order by d.created_at desc limit v_limit)
    union all
    (select c.published_at, 'course'::text, c.academy_id, a.name, c.title || ' was published'
     from public.courses c join public.academies a on a.id = c.academy_id
     where c.published_at is not null and (p_academy is null or c.academy_id = p_academy) order by c.published_at desc limit v_limit)
    union all
    (select x.issued_at, 'certificate'::text, x.academy_id, a.name, x.recipient_name || ' earned a certificate in ' || x.course_title
     from public.certificates x join public.academies a on a.id = x.academy_id
     where v_students and (p_academy is null or x.academy_id = p_academy) order by x.issued_at desc limit v_limit)
    union all
    (select i.paid_at, 'invoice'::text, i.academy_id, a.name, 'Invoice ' || i.code || ' was paid'
     from public.academy_invoices i join public.academies a on a.id = i.academy_id
     where v_full and i.status = 'paid' and (p_academy is null or i.academy_id = p_academy) order by i.paid_at desc limit v_limit)
    union all
    (select a.created_at, 'academy'::text, a.id, a.name, a.name || ' registered'
     from public.academies a where p_academy is null order by a.created_at desc limit v_limit)
  ) feed(happened_at, kind, academy_id, academy_name, summary)
  order by feed.happened_at desc limit v_limit;
end $$;

-- ---------------------------------------------------------------------------------------------------------- the team
-- The team list now says what each helper may do. Owner and full administrators only: it shows email addresses.
drop function public.academy_team(uuid);
create function public.academy_team(p_academy uuid)
returns table (user_id uuid, full_name text, email text, role public.membership_role, status public.membership_status, joined_at timestamptz,
               scopes text[], staff_title text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select m.user_id, p.full_name, u.email::text, m.role, m.status, m.created_at, m.scopes, m.staff_title
  from public.memberships m
  left join public.profiles p on p.id = m.user_id
  left join auth.users u on u.id = m.user_id
  where m.academy_id = p_academy and m.role in ('academy_owner', 'academy_admin', 'instructor') and m.status in ('active', 'suspended')
  order by case m.role when 'academy_owner' then 0 when 'academy_admin' then 1 else 2 end, m.created_at;
end $$;
revoke execute on function public.academy_team(uuid) from public, anon;
grant execute on function public.academy_team(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------- invitations
alter table public.academy_invites add column scopes text[]
  check (scopes is null or (cardinality(scopes) > 0 and scopes <@ array['students', 'admissions', 'classes', 'fees', 'announcements']::text[]));
alter table public.academy_invites add column staff_title text check (staff_title is null or char_length(staff_title) between 2 and 40);

-- Same address and role as before; two optional arguments carry the helper's permissions. Calls with three arguments keep working.
drop function public.invite_to_academy(uuid, text, public.membership_role);
create function public.invite_to_academy(
  p_academy uuid, p_email text, p_role public.membership_role, p_scopes text[] default null, p_title text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(trim(coalesce(p_email, ''))); v_token text; v_id uuid;
  v_title text := nullif(trim(coalesce(p_title, '')), ''); v_scopes text[];
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if p_role not in ('instructor', 'academy_admin') then raise exception 'Invite someone as a teacher or an admin' using errcode = '22023'; end if;

  if p_scopes is not null then
    select coalesce(array_agg(distinct x order by x), '{}') into v_scopes from unnest(p_scopes) x;
  end if;
  if p_role = 'instructor' and (v_scopes is not null or v_title is not null) then
    raise exception 'A teacher does not get helper permissions. Invite them as an admin helper instead.' using errcode = '22023';
  end if;
  if v_scopes is not null and (cardinality(v_scopes) = 0 or not v_scopes <@ array['students', 'admissions', 'classes', 'fees', 'announcements']::text[]) then
    raise exception 'Choose what this person may do' using errcode = '22023';
  end if;
  if v_title is not null and char_length(v_title) not between 2 and 40 then raise exception 'Keep the job title between 2 and 40 characters' using errcode = '22023'; end if;

  -- Teachers and limited helpers may be invited by the owner or a full admin; a full administrator only by the owner.
  if not (public.is_super_admin() or (public.is_academy_staff(p_academy)
          and (p_role = 'instructor' or v_scopes is not null or public.has_academy_role(p_academy, array['academy_owner']::public.membership_role[])))) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then raise exception 'Enter a valid email address' using errcode = '22023'; end if;

  update public.academy_invites set status = 'revoked'
    where academy_id = p_academy and email = v_email and role = p_role and status = 'pending';
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.academy_invites (academy_id, email, role, token_hash, invited_by, scopes, staff_title)
  values (p_academy, v_email, p_role, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), auth.uid(), v_scopes, v_title) returning id into v_id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'academy.invited', 'academy', p_academy::text,
          jsonb_build_object('invite_id', v_id, 'email', v_email, 'role', p_role, 'scopes', to_jsonb(v_scopes)));
  return v_token;
end $$;
revoke execute on function public.invite_to_academy(uuid, text, public.membership_role, text[], text) from public, anon;
grant execute on function public.invite_to_academy(uuid, text, public.membership_role, text[], text) to authenticated;

create or replace function public.accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare i public.academy_invites%rowtype; v_active boolean;
begin
  if auth.uid() is null then raise exception 'Sign in to accept' using errcode = '28000'; end if;
  select * into i from public.academy_invites where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex') for update;
  if not found or i.status <> 'pending' or i.expires_at < now() then
    raise exception 'This invitation is not valid any more. Ask the academy for a new one.' using errcode = 'P0002';
  end if;
  select (status = 'active' and deleted_at is null) into v_active from public.academies where id = i.academy_id;
  if not coalesce(v_active, false) then raise exception 'This academy is not open yet' using errcode = '55000'; end if;
  insert into public.memberships (academy_id, user_id, role, status, scopes, staff_title) values (i.academy_id, auth.uid(), i.role, 'active', i.scopes, i.staff_title)
    on conflict (academy_id, user_id, role) do update set status = 'active', scopes = excluded.scopes, staff_title = excluded.staff_title;
  update public.academy_invites set status = 'accepted', accepted_by = auth.uid(), accepted_at = now() where id = i.id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), i.academy_id, 'academy.invite_accepted', 'academy', i.academy_id::text,
          jsonb_build_object('invite_id', i.id, 'role', i.role, 'scopes', to_jsonb(i.scopes)));
  return i.academy_id;
end $$;

-- The owner changes what a helper may do (or makes them a full administrator again by passing null scopes).
create function public.set_staff_access(p_academy uuid, p_user uuid, p_scopes text[], p_title text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.memberships%rowtype; v_scopes text[]; v_title text := nullif(trim(coalesce(p_title, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_academy_role(p_academy, array['academy_owner']::public.membership_role[])) then
    raise exception 'Only the owner can change what an admin may do' using errcode = '42501';
  end if;
  select * into m from public.memberships where academy_id = p_academy and user_id = p_user and role = 'academy_admin' and status in ('active', 'suspended') for update;
  if not found then raise exception 'Team member not found' using errcode = 'P0002'; end if;
  if p_scopes is not null then
    select coalesce(array_agg(distinct x order by x), '{}') into v_scopes from unnest(p_scopes) x;
    if cardinality(v_scopes) = 0 or not v_scopes <@ array['students', 'admissions', 'classes', 'fees', 'announcements']::text[] then
      raise exception 'Choose what this person may do' using errcode = '22023';
    end if;
  end if;
  if v_title is not null and char_length(v_title) not between 2 and 40 then raise exception 'Keep the job title between 2 and 40 characters' using errcode = '22023'; end if;
  update public.memberships set scopes = v_scopes, staff_title = v_title where id = m.id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'staff.access_changed', 'academy', p_academy::text,
          jsonb_build_object('user_id', p_user, 'scopes', to_jsonb(v_scopes), 'title', v_title));
end $$;
revoke execute on function public.set_staff_access(uuid, uuid, text[], text) from public, anon;
grant execute on function public.set_staff_access(uuid, uuid, text[], text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------- student import
-- Someone on the academy's spreadsheet who has not signed up yet. They are matched by email, and only once that email is confirmed.
create table public.student_preregistrations (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  full_name text check (full_name is null or char_length(full_name) between 2 and 120),
  phone text check (phone is null or phone ~ '^\+?[0-9 ()-]{7,20}$'),
  course_id uuid references public.courses (id) on delete set null,
  batch_id uuid references public.academy_batches (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'claimed', 'cancelled')),
  created_by uuid references auth.users (id) on delete set null,
  claimed_by uuid references auth.users (id) on delete set null,
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index student_prereg_open_idx on public.student_preregistrations (academy_id, email) where status = 'pending';
create index student_prereg_email_idx on public.student_preregistrations (email) where status = 'pending';
alter table public.student_preregistrations enable row level security;
create policy student_prereg_read on public.student_preregistrations for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'students'));
revoke all on public.student_preregistrations from anon, authenticated;
grant select on public.student_preregistrations to authenticated;

-- One student, one academy: make them a student, enroll them in the course and put them in the batch. Raises when something is not
-- allowed (suspended, course full, batch full); the callers decide what to do with that. Never callable by clients.
create function public.apply_student_import(p_academy uuid, p_user uuid, p_phone text, p_course uuid, p_batch uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.academy_batches%rowtype; v_active integer; v_in boolean;
begin
  if exists (select 1 from public.memberships where academy_id = p_academy and user_id = p_user and role = 'student' and status in ('suspended', 'removed')) then
    raise exception 'This person is suspended or removed from the academy' using errcode = '42501';
  end if;
  insert into public.memberships (academy_id, user_id, role, status, phone) values (p_academy, p_user, 'student', 'active', p_phone)
    on conflict (academy_id, user_id, role) do update set phone = coalesce(excluded.phone, public.memberships.phone);
  if p_course is not null then perform public.enroll_user(p_course, p_user); end if;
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

-- Rows are {"name","email","phone"}. A bad row is reported and skipped; the rest still go in.
-- Someone who already has a confirmed account is added straight away; everyone else waits and joins on their first sign-in.
create function public.import_students(p_academy uuid, p_rows jsonb, p_course uuid default null, p_batch uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb; v_i integer := 0; v_n integer; v_email text; v_name text; v_phone text; v_uid uuid; v_confirmed boolean; v_found boolean;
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
      if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then v_why := 'The email address is not valid';
      elsif v_email = any (v_seen) then v_why := 'This email is listed more than once';
      elsif v_name is not null and char_length(v_name) not between 2 and 120 then v_why := 'The name must be 2 to 120 characters';
      elsif v_phone is not null and v_phone !~ '^\+?[0-9 ()-]{7,20}$' then v_why := 'The phone number is not valid';
      end if;
    end if;

    if v_why is null then
      v_seen := v_seen || v_email;
      select u.id, u.email_confirmed_at is not null into v_uid, v_confirmed from auth.users u where u.email = v_email limit 1;
      v_found := found;
      if v_found and v_confirmed then
        begin
          perform public.apply_student_import(p_academy, v_uid, v_phone, p_course, p_batch);
          v_joined := v_joined + 1;
        exception when sqlstate '42501' or sqlstate '55000' or sqlstate '53400' or sqlstate '22023' or sqlstate 'P0002' then
          v_why := sqlerrm;
        end;
      else
        insert into public.student_preregistrations as sp (academy_id, email, full_name, phone, course_id, batch_id, created_by)
        values (p_academy, v_email, v_name, v_phone, p_course, p_batch, auth.uid())
        on conflict (academy_id, email) where status = 'pending'
        do update set full_name = coalesce(excluded.full_name, sp.full_name), phone = coalesce(excluded.phone, sp.phone),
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

-- Called when a student signs in: anything waiting for their confirmed email address is applied. Returns how many academies they joined.
create function public.claim_student_preregistrations() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_email text; v_ok boolean; p public.student_preregistrations%rowtype; v_n integer := 0;
begin
  if auth.uid() is null then return 0; end if;
  select lower(u.email), u.email_confirmed_at is not null into v_email, v_ok from auth.users u where u.id = auth.uid();
  if v_email is null or not coalesce(v_ok, false) then return 0; end if;
  for p in select * from public.student_preregistrations where email = v_email and status = 'pending' order by created_at for update skip locked loop
    if public.academy_is_live(p.academy_id) and exists (select 1 from public.academies a where a.id = p.academy_id and a.status = 'active' and a.deleted_at is null) then
      begin
        perform public.apply_student_import(p.academy_id, auth.uid(), p.phone, p.course_id, p.batch_id);
        update public.student_preregistrations set status = 'claimed', claimed_by = auth.uid(), claimed_at = now() where id = p.id;
        v_n := v_n + 1;
      exception when sqlstate '42501' or sqlstate '55000' or sqlstate '53400' or sqlstate '22023' or sqlstate 'P0002' then
        null;   -- suspended, course or batch full, course gone: it stays waiting and the academy can sort it out
      end;
    end if;
  end loop;
  return v_n;
end $$;

create function public.cancel_preregistration(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.student_preregistrations%rowtype;
begin
  select * into p from public.student_preregistrations where id = p_id for update;
  if not found or not (public.is_super_admin() or public.has_scope(p.academy_id, 'students')) then raise exception 'Not found' using errcode = 'P0002'; end if;
  update public.student_preregistrations set status = 'cancelled' where id = p_id and status = 'pending';
end $$;

revoke execute on function public.import_students(uuid, jsonb, uuid, uuid), public.claim_student_preregistrations(), public.cancel_preregistration(uuid) from public, anon;
grant execute on function public.import_students(uuid, jsonb, uuid, uuid), public.claim_student_preregistrations(), public.cancel_preregistration(uuid) to authenticated;

-- ===== 20261119000037_storefront_app_name.sql =====
-- Migration 37: the installable app. An academy's public page (and the app manifest built from it) needs the short name the academy chose
-- for its home-screen icon. academy_storefront() is the one function that hands out an academy's public face, so the name goes there.
-- Run after migration 35 (which adds academies.app_short_name). Safe to run twice.

create or replace function public.academy_storefront(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.academies%rowtype; v_wl boolean; v_live boolean;
begin
  select * into a from public.academies where slug = lower(coalesce(p_slug, '')) and status = 'active' and deleted_at is null;
  if not found then return null; end if;
  select coalesce(p.white_label, false) into v_wl from public.academy_subscriptions s join public.academy_plans p on p.id = s.plan_id where s.academy_id = a.id;
  v_live := public.academy_is_live(a.id);
  return jsonb_build_object(
    'id', a.id, 'slug', a.slug, 'name', a.name, 'tagline', a.tagline, 'description', a.description, 'welcome_message', a.welcome_message,
    'logo_url', a.logo_url, 'cover_url', a.cover_url, 'brand_color', a.brand_color, 'accent_color', a.accent_color,
    'contact_email', a.contact_email, 'contact_whatsapp', a.contact_whatsapp, 'website_url', a.website_url,
    'facebook_url', a.facebook_url, 'youtube_url', a.youtube_url, 'instagram_url', a.instagram_url, 'city', a.city, 'country', a.country,
    'app_short_name', a.app_short_name,
    'accepting', a.admissions_open and v_live,
    'show_brand', not (a.hide_platform_brand and coalesce(v_wl, true)),
    'courses', (select count(*) from public.courses c where c.academy_id = a.id and c.status = 'published' and c.deleted_at is null),
    'students', (select count(*) from public.memberships m where m.academy_id = a.id and m.role = 'student' and m.status = 'active'),
    'teachers', (select count(*) from public.memberships m where m.academy_id = a.id and m.role = 'instructor' and m.status = 'active'));
end $$;
revoke all on function public.academy_storefront(text) from public;
grant execute on function public.academy_storefront(text) to anon, authenticated;
