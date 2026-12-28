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
