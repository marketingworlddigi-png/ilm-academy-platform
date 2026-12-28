-- Migration 38: report cards. An academy sets up a term (for example "Term 1 2026"), adds the tests and exams of that term, enters each
-- student's marks, writes a short remark, and publishes. A published term gives every student a printable report card: marks per
-- subject, total, percentage, grade, pass or not, attendance during the term, the teacher's remark and a conduct line.
--
-- Who may do what: the owner, a full administrator and a helper holding the "classes" scope (migration 31) do everything. Teachers
-- and other helpers see none of it. A student sees only their own marks, and only once the term is published. Clients can only read;
-- every change goes through a function that checks the rules and explains a refusal in plain words.
--
-- How marks count: an absent student scores 0 for that test; a mark that has not been entered yet is left out until it is.
-- Structure (adding or removing a term's tests, changing the full marks) is locked while a term is published; marks and remarks can
-- still be corrected. Grades: A+ 90 and over, A 80, B 70, C 60, D 50, E 40, F below 40. "Pass" uses the term's own pass percentage.

-- A published term tells the student, so the inbox needs one more kind of notice.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('announcement', 'class_reminder', 'class_cancelled', 'batch_added', 'fee_new', 'fee_due', 'fee_overdue',
  'payment_received', 'payment_rejected', 'payment_voided', 'payment_submitted', 'admission_new', 'admission_decision', 'general', 'report_card'));

create function public.grade_for(p_percent numeric) returns text language sql immutable set search_path = '' as $$
  select case when p_percent is null then null when p_percent >= 90 then 'A+' when p_percent >= 80 then 'A' when p_percent >= 70 then 'B'
              when p_percent >= 60 then 'C' when p_percent >= 50 then 'D' when p_percent >= 40 then 'E' else 'F' end;
$$;

-- ----------------------------------------------------------------------------------------------------------------- tables
create table public.report_terms (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 80),
  starts_on date not null,
  ends_on date not null,
  pass_percent integer not null default 40 check (pass_percent between 1 and 100),
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create unique index report_terms_title_idx on public.report_terms (academy_id, lower(title));
create trigger report_terms_touch before update on public.report_terms for each row execute function public.touch_updated_at();

create table public.report_assessments (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  term_id uuid not null references public.report_terms (id) on delete cascade,
  batch_id uuid references public.academy_batches (id) on delete set null,
  subject text not null check (char_length(subject) between 2 and 60),
  title text not null check (char_length(title) between 2 and 80),
  max_marks numeric(7, 2) not null check (max_marks > 0 and max_marks <= 1000),
  held_on date,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index report_assessments_name_idx on public.report_assessments (term_id, lower(subject), lower(title));

create table public.report_marks (
  assessment_id uuid not null references public.report_assessments (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  academy_id uuid not null references public.academies (id) on delete cascade,
  marks numeric(7, 2) check (marks is null or marks >= 0),
  absent boolean not null default false,
  note text check (note is null or char_length(note) <= 200),
  entered_by uuid references auth.users (id) on delete set null,
  entered_at timestamptz not null default now(),
  primary key (assessment_id, student_id),
  check (not (absent and marks is not null))
);
create index report_marks_student_idx on public.report_marks (student_id, academy_id);

create table public.report_remarks (
  term_id uuid not null references public.report_terms (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  academy_id uuid not null references public.academies (id) on delete cascade,
  remark text check (remark is null or char_length(remark) <= 500),
  conduct text check (conduct is null or conduct in ('excellent', 'good', 'satisfactory', 'needs_improvement')),
  entered_by uuid references auth.users (id) on delete set null,
  entered_at timestamptz not null default now(),
  primary key (term_id, student_id)
);

-- ------------------------------------------------------------------------------------------------------------ RLS (read only)
alter table public.report_terms enable row level security;
alter table public.report_assessments enable row level security;
alter table public.report_marks enable row level security;
alter table public.report_remarks enable row level security;

create policy report_terms_read on public.report_terms for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'classes'));
create policy report_assessments_read on public.report_assessments for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'classes'));
create policy report_marks_read on public.report_marks for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'classes'));
create policy report_remarks_read on public.report_remarks for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'classes'));

revoke all on public.report_terms, public.report_assessments, public.report_marks, public.report_remarks from anon, authenticated;
grant select on public.report_terms, public.report_assessments, public.report_marks, public.report_remarks to authenticated;

-- ------------------------------------------------------------------------------------------------------- internal helpers
-- Who may run report cards in an academy.
create function public.can_run_reports(p_academy uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (public.is_super_admin() or public.has_scope(p_academy, 'classes'));
$$;
revoke all on function public.can_run_reports(uuid) from public, anon;
grant execute on function public.can_run_reports(uuid) to authenticated;

-- One student's card for one term, as JSON. No permission check: only the wrappers below may call it.
create function public.report_card_json(p_term uuid, p_student uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  t public.report_terms%rowtype; v_subjects jsonb; v_marks numeric; v_max numeric; v_name text; v_att jsonb; v_rem public.report_remarks%rowtype;
  v_present integer; v_late integer; v_absent integer; v_excused integer; v_percent numeric;
begin
  select * into t from public.report_terms where id = p_term;
  if not found then return null; end if;
  select coalesce(nullif(full_name, ''), 'Student') into v_name from public.profiles where id = p_student;

  -- One entry per subject, each listing its tests. A test with no mark entered yet is shown but not counted.
  select coalesce(jsonb_agg(s order by s.subject), '[]'::jsonb) into v_subjects from (
    select a.subject_name as subject,
           jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'held_on', a.held_on, 'max', a.max_marks, 'marks', a.marks, 'absent', a.absent, 'note', a.note) order by a.held_on nulls last, a.title) as tests,
           coalesce(sum(a.max_marks) filter (where a.counted), 0) as max_total,
           coalesce(sum(coalesce(a.marks, 0)) filter (where a.counted), 0) as marks_total,
           case when coalesce(sum(a.max_marks) filter (where a.counted), 0) = 0 then null
                else round(100.0 * sum(coalesce(a.marks, 0)) filter (where a.counted) / sum(a.max_marks) filter (where a.counted), 1) end as percent,
           public.grade_for(case when coalesce(sum(a.max_marks) filter (where a.counted), 0) = 0 then null
                else 100.0 * sum(coalesce(a.marks, 0)) filter (where a.counted) / sum(a.max_marks) filter (where a.counted) end) as grade
    from (
      select x.id, x.subject as subject_name, x.title, x.held_on, x.max_marks, m.marks, coalesce(m.absent, false) as absent, m.note,
             (m.assessment_id is not null and (m.marks is not null or m.absent)) as counted
      from public.report_assessments x
      left join public.report_marks m on m.assessment_id = x.id and m.student_id = p_student
      where x.term_id = p_term
    ) a
    group by a.subject_name
  ) s;

  select coalesce(sum(x.max_marks), 0), coalesce(sum(coalesce(m.marks, 0)), 0) into v_max, v_marks
  from public.report_assessments x join public.report_marks m on m.assessment_id = x.id and m.student_id = p_student and (m.marks is not null or m.absent)
  where x.term_id = p_term;
  v_percent := case when v_max = 0 then null else round(100.0 * v_marks / v_max, 1) end;

  -- Attendance on the days the term covers (Pakistan time), counted the way the attendance pages count it.
  select count(*) filter (where a.status = 'present'), count(*) filter (where a.status = 'late'), count(*) filter (where a.status = 'absent'), count(*) filter (where a.status = 'excused')
  into v_present, v_late, v_absent, v_excused
  from public.class_attendance a join public.class_sessions cs on cs.id = a.session_id
  where a.student_id = p_student and a.academy_id = t.academy_id and cs.status = 'held'
    and (cs.starts_at at time zone 'Asia/Karachi')::date between t.starts_on and t.ends_on;
  v_att := case when v_present + v_late + v_absent + v_excused = 0 then null
    else jsonb_build_object('present', v_present, 'late', v_late, 'absent', v_absent, 'excused', v_excused,
      'percent', case when v_present + v_late + v_absent = 0 then null else round(100.0 * (v_present + v_late) / (v_present + v_late + v_absent))::integer end) end;

  select * into v_rem from public.report_remarks where term_id = p_term and student_id = p_student;
  return jsonb_build_object(
    'academy_id', t.academy_id, 'term_id', t.id, 'title', t.title, 'starts_on', t.starts_on, 'ends_on', t.ends_on, 'pass_percent', t.pass_percent, 'status', t.status, 'published_at', t.published_at,
    'student_id', p_student, 'student_name', v_name, 'subjects', v_subjects,
    'max_total', v_max, 'marks_total', v_marks, 'percent', v_percent, 'grade', public.grade_for(v_percent),
    'passed', case when v_percent is null then null else v_percent >= t.pass_percent end,
    'attendance', v_att, 'remark', v_rem.remark, 'conduct', v_rem.conduct);
end $$;
revoke all on function public.report_card_json(uuid, uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------------------------------------------------- terms
create function public.save_report_term(p_academy uuid, p_id uuid default null, p_title text default null, p_starts_on date default null, p_ends_on date default null, p_pass_percent integer default 40)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_id; v_title text := nullif(trim(coalesce(p_title, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.can_run_reports(p_academy) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v_id is not null and not exists (select 1 from public.report_terms where id = v_id and academy_id = p_academy) then raise exception 'Term not found' using errcode = 'P0002'; end if;
  if v_title is null or char_length(v_title) not between 2 and 80 then raise exception 'Give the term a name of 2 to 80 characters' using errcode = '22023'; end if;
  if p_starts_on is null or p_ends_on is null then raise exception 'Choose the first and last day of the term' using errcode = '22023'; end if;
  if p_ends_on < p_starts_on then raise exception 'The last day is before the first day' using errcode = '22023'; end if;
  if p_pass_percent is null or p_pass_percent not between 1 and 100 then raise exception 'The pass mark is a percentage from 1 to 100' using errcode = '22023'; end if;
  if exists (select 1 from public.report_terms where academy_id = p_academy and lower(title) = lower(v_title) and id is distinct from v_id) then
    raise exception 'You already have a term called "%". Choose another name.', v_title using errcode = '23505';
  end if;
  if v_id is null then
    insert into public.report_terms (academy_id, title, starts_on, ends_on, pass_percent, created_by) values (p_academy, v_title, p_starts_on, p_ends_on, p_pass_percent, auth.uid()) returning id into v_id;
  else
    update public.report_terms set title = v_title, starts_on = p_starts_on, ends_on = p_ends_on, pass_percent = p_pass_percent where id = v_id;
  end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, case when p_id is null then 'report_term.created' else 'report_term.updated' end, 'report_term', v_id::text, jsonb_build_object('title', v_title));
  return v_id;
end $$;

-- Publish (students see their cards and are told) or take a term back to draft. Publishing needs at least one mark entered.
create function public.set_report_term_published(p_term uuid, p_publish boolean) returns integer
language plpgsql security definer set search_path = '' as $$
declare t public.report_terms%rowtype; v_users uuid[]; v_told integer := 0;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into t from public.report_terms where id = p_term for update;
  if not found then raise exception 'Term not found' using errcode = 'P0002'; end if;
  if not public.can_run_reports(t.academy_id) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_publish then
    if t.status = 'published' then raise exception 'This term is already published' using errcode = '55000'; end if;
    select coalesce(array_agg(distinct m.student_id), '{}'::uuid[]) into v_users
    from public.report_marks m join public.report_assessments a on a.id = m.assessment_id
    where a.term_id = t.id and (m.marks is not null or m.absent);
    if cardinality(v_users) = 0 then raise exception 'Enter some marks before publishing' using errcode = '55000'; end if;
    update public.report_terms set status = 'published', published_at = now() where id = t.id;
    v_told := public.notify_users(t.academy_id, v_users, 'report_card', 'Your report card is ready: ' || t.title, null,
      jsonb_build_object('term', t.title, 'term_id', t.id), '/learn/report-cards', 'report-card:' || t.id, true);
  else
    if t.status <> 'published' then raise exception 'This term is not published' using errcode = '55000'; end if;
    update public.report_terms set status = 'draft', published_at = null where id = t.id;
  end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), t.academy_id, case when p_publish then 'report_term.published' else 'report_term.unpublished' end, 'report_term', t.id::text, jsonb_build_object('title', t.title));
  return v_told;
end $$;

create function public.delete_report_term(p_term uuid) returns void language plpgsql security definer set search_path = '' as $$
declare t public.report_terms%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into t from public.report_terms where id = p_term for update;
  if not found then raise exception 'Term not found' using errcode = 'P0002'; end if;
  if not public.can_run_reports(t.academy_id) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if t.status = 'published' then raise exception 'Take the term back to draft before deleting it' using errcode = '55000'; end if;
  delete from public.report_terms where id = t.id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), t.academy_id, 'report_term.deleted', 'report_term', t.id::text, jsonb_build_object('title', t.title));
end $$;

-- ------------------------------------------------------------------------------------------------------------- tests
create function public.save_assessment(p_term uuid, p_id uuid default null, p_subject text default null, p_title text default null, p_max numeric default null, p_held_on date default null, p_batch uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare t public.report_terms%rowtype; v_id uuid := p_id; v_subject text := nullif(trim(coalesce(p_subject, '')), ''); v_title text := nullif(trim(coalesce(p_title, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into t from public.report_terms where id = p_term;
  if not found then raise exception 'Term not found' using errcode = 'P0002'; end if;
  if not public.can_run_reports(t.academy_id) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if t.status = 'published' then raise exception 'Take the term back to draft before changing its tests' using errcode = '55000'; end if;
  if v_id is not null and not exists (select 1 from public.report_assessments where id = v_id and term_id = t.id) then raise exception 'Test not found' using errcode = 'P0002'; end if;
  if v_subject is null or char_length(v_subject) not between 2 and 60 then raise exception 'Give the subject a name of 2 to 60 characters' using errcode = '22023'; end if;
  if v_title is null or char_length(v_title) not between 2 and 80 then raise exception 'Give the test a name of 2 to 80 characters' using errcode = '22023'; end if;
  if p_max is null or p_max <= 0 or p_max > 1000 then raise exception 'Full marks is a number from 1 to 1000' using errcode = '22023'; end if;
  if p_batch is not null and not exists (select 1 from public.academy_batches where id = p_batch and academy_id = t.academy_id) then raise exception 'That batch does not belong to this academy' using errcode = '22023'; end if;
  if v_id is not null and exists (select 1 from public.report_marks where assessment_id = v_id and marks > p_max) then
    raise exception 'Some students already have more than % marks. Correct those first.', p_max using errcode = '22023';
  end if;
  if exists (select 1 from public.report_assessments where term_id = t.id and lower(subject) = lower(v_subject) and lower(title) = lower(v_title) and id is distinct from v_id) then
    raise exception 'This term already has "%" for %', v_title, v_subject using errcode = '23505';
  end if;
  if v_id is null then
    insert into public.report_assessments (academy_id, term_id, batch_id, subject, title, max_marks, held_on, created_by)
    values (t.academy_id, t.id, p_batch, v_subject, v_title, p_max, p_held_on, auth.uid()) returning id into v_id;
  else
    update public.report_assessments set batch_id = p_batch, subject = v_subject, title = v_title, max_marks = p_max, held_on = p_held_on where id = v_id;
  end if;
  return v_id;
end $$;

create function public.delete_assessment(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare a public.report_assessments%rowtype; v_status text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into a from public.report_assessments where id = p_id;
  if not found then raise exception 'Test not found' using errcode = 'P0002'; end if;
  if not public.can_run_reports(a.academy_id) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select status into v_status from public.report_terms where id = a.term_id;
  if v_status = 'published' then raise exception 'Take the term back to draft before changing its tests' using errcode = '55000'; end if;
  delete from public.report_assessments where id = a.id;
end $$;

-- The students a test is marked for: the test's batch when it has one, otherwise every student of the academy; plus anyone already marked.
create function public.assessment_sheet(p_assessment uuid)
returns table (student_id uuid, full_name text, marks numeric, absent boolean, note text)
language plpgsql stable security definer set search_path = '' as $$
declare a public.report_assessments%rowtype;
begin
  select * into a from public.report_assessments where id = p_assessment;
  if not found or not public.can_run_reports(a.academy_id) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select u.sid, coalesce(nullif(p.full_name, ''), 'Student'), m.marks, coalesce(m.absent, false), m.note
  from (
    select bs.student_id as sid from public.batch_students bs where a.batch_id is not null and bs.batch_id = a.batch_id and bs.status = 'active'
    union
    select ms.user_id from public.memberships ms where a.batch_id is null and ms.academy_id = a.academy_id and ms.role = 'student' and ms.status = 'active'
    union
    select rm.student_id from public.report_marks rm where rm.assessment_id = a.id
  ) u
  left join public.profiles p on p.id = u.sid
  left join public.report_marks m on m.assessment_id = a.id and m.student_id = u.sid
  order by lower(coalesce(nullif(p.full_name, ''), 'Student')), u.sid;
end $$;

-- Save marks for many students at once: [{"student_id": "...", "marks": 42.5, "absent": false, "note": "..."}]. A row with no mark, not absent
-- and no note clears that student's mark. Returns how many rows were saved or cleared.
create function public.save_marks(p_assessment uuid, p_marks jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare a public.report_assessments%rowtype; r jsonb; v_student uuid; v_marks numeric; v_absent boolean; v_note text; v_count integer := 0;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into a from public.report_assessments where id = p_assessment;
  if not found then raise exception 'Test not found' using errcode = 'P0002'; end if;
  if not public.can_run_reports(a.academy_id) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_marks is null or jsonb_typeof(p_marks) <> 'array' then raise exception 'Send the marks as a list' using errcode = '22023'; end if;
  if jsonb_array_length(p_marks) > 1000 then raise exception 'Save at most 1000 students at a time' using errcode = '22023'; end if;
  for r in select * from jsonb_array_elements(p_marks) loop
    begin
      v_student := (r ->> 'student_id')::uuid;
      v_marks := nullif(trim(coalesce(r ->> 'marks', '')), '')::numeric;
    exception when others then raise exception 'One of the marks is not a number' using errcode = '22023';
    end;
    v_absent := coalesce((r ->> 'absent')::boolean, false);
    v_note := nullif(trim(coalesce(r ->> 'note', '')), '');
    if v_note is not null and char_length(v_note) > 200 then raise exception 'Keep each note under 200 characters' using errcode = '22023'; end if;
    if not exists (select 1 from public.memberships where academy_id = a.academy_id and user_id = v_student and role = 'student' and status in ('active', 'suspended')) then
      raise exception 'One of these people is not a student of this academy' using errcode = '22023';
    end if;
    if v_absent then v_marks := null; end if;
    if v_marks is not null and (v_marks < 0 or v_marks > a.max_marks) then
      raise exception 'Marks must be between 0 and % for "%"', a.max_marks, a.title using errcode = '22023';
    end if;
    if v_marks is null and not v_absent and v_note is null then
      delete from public.report_marks where assessment_id = a.id and student_id = v_student;
    else
      insert into public.report_marks (assessment_id, student_id, academy_id, marks, absent, note, entered_by, entered_at)
      values (a.id, v_student, a.academy_id, v_marks, v_absent, v_note, auth.uid(), now())
      on conflict (assessment_id, student_id) do update set marks = excluded.marks, absent = excluded.absent, note = excluded.note, entered_by = excluded.entered_by, entered_at = now();
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- ------------------------------------------------------------------------------------------------------------- remarks
create function public.save_report_remark(p_term uuid, p_student uuid, p_remark text default null, p_conduct text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.report_terms%rowtype; v_remark text := nullif(trim(coalesce(p_remark, '')), ''); v_conduct text := nullif(trim(coalesce(p_conduct, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into t from public.report_terms where id = p_term;
  if not found then raise exception 'Term not found' using errcode = 'P0002'; end if;
  if not public.can_run_reports(t.academy_id) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v_remark is not null and char_length(v_remark) > 500 then raise exception 'Keep the remark under 500 characters' using errcode = '22023'; end if;
  if v_conduct is not null and v_conduct not in ('excellent', 'good', 'satisfactory', 'needs_improvement') then raise exception 'Choose a conduct from the list' using errcode = '22023'; end if;
  if not exists (select 1 from public.memberships where academy_id = t.academy_id and user_id = p_student and role = 'student' and status in ('active', 'suspended')) then
    raise exception 'That person is not a student of this academy' using errcode = '22023';
  end if;
  if v_remark is null and v_conduct is null then
    delete from public.report_remarks where term_id = t.id and student_id = p_student;
  else
    insert into public.report_remarks (term_id, student_id, academy_id, remark, conduct, entered_by, entered_at)
    values (t.id, p_student, t.academy_id, v_remark, v_conduct, auth.uid(), now())
    on conflict (term_id, student_id) do update set remark = excluded.remark, conduct = excluded.conduct, entered_by = excluded.entered_by, entered_at = now();
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------- reads
-- Every student who has a mark or a remark in the term, with totals, for the results table. Staff only.
create function public.term_results(p_term uuid)
returns table (student_id uuid, full_name text, tests_marked integer, max_total numeric, marks_total numeric, percent numeric, grade text, passed boolean, has_remark boolean)
language plpgsql stable security definer set search_path = '' as $$
declare t public.report_terms%rowtype;
begin
  select * into t from public.report_terms where id = p_term;
  if not found or not public.can_run_reports(t.academy_id) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  with per as (
    select m.student_id as sid, count(*)::integer as n, sum(a.max_marks) as mx, sum(coalesce(m.marks, 0)) as got
    from public.report_marks m join public.report_assessments a on a.id = m.assessment_id
    where a.term_id = t.id and (m.marks is not null or m.absent)
    group by m.student_id
  )
  select s.sid, coalesce(nullif(p.full_name, ''), 'Student'), coalesce(per.n, 0), coalesce(per.mx, 0), coalesce(per.got, 0),
         case when coalesce(per.mx, 0) = 0 then null else round(100.0 * per.got / per.mx, 1) end,
         public.grade_for(case when coalesce(per.mx, 0) = 0 then null else 100.0 * per.got / per.mx end),
         case when coalesce(per.mx, 0) = 0 then null else 100.0 * per.got / per.mx >= t.pass_percent end,
         exists (select 1 from public.report_remarks r where r.term_id = t.id and r.student_id = s.sid)
  from (select per2.sid from per per2 union select r2.student_id from public.report_remarks r2 where r2.term_id = t.id) s
  left join per on per.sid = s.sid
  left join public.profiles p on p.id = s.sid
  order by lower(coalesce(nullif(p.full_name, ''), 'Student'));
end $$;

-- One student's card, for staff, in any state of the term.
create function public.staff_report_card(p_term uuid, p_student uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_academy uuid;
begin
  select academy_id into v_academy from public.report_terms where id = p_term;
  if v_academy is null or not public.can_run_reports(v_academy) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return public.report_card_json(p_term, p_student);
end $$;

-- The signed-in student's own published cards in one academy, newest term first. A term the student has no marks in is left out.
create function public.my_report_cards(p_academy uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.is_academy_student(p_academy) then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(public.report_card_json(t.id, auth.uid()) order by t.ends_on desc, t.created_at desc)
    from public.report_terms t
    where t.academy_id = p_academy and t.status = 'published'
      and exists (select 1 from public.report_marks m join public.report_assessments a on a.id = m.assessment_id
                  where a.term_id = t.id and m.student_id = auth.uid() and (m.marks is not null or m.absent))
  ), '[]'::jsonb);
end $$;

revoke execute on function
  public.save_report_term(uuid, uuid, text, date, date, integer), public.set_report_term_published(uuid, boolean), public.delete_report_term(uuid),
  public.save_assessment(uuid, uuid, text, text, numeric, date, uuid), public.delete_assessment(uuid), public.assessment_sheet(uuid), public.save_marks(uuid, jsonb),
  public.save_report_remark(uuid, uuid, text, text), public.term_results(uuid), public.staff_report_card(uuid, uuid), public.my_report_cards(uuid)
from public, anon;
grant execute on function
  public.save_report_term(uuid, uuid, text, date, date, integer), public.set_report_term_published(uuid, boolean), public.delete_report_term(uuid),
  public.save_assessment(uuid, uuid, text, text, numeric, date, uuid), public.delete_assessment(uuid), public.assessment_sheet(uuid), public.save_marks(uuid, jsonb),
  public.save_report_remark(uuid, uuid, text, text), public.term_results(uuid), public.staff_report_card(uuid, uuid), public.my_report_cards(uuid)
to authenticated;
