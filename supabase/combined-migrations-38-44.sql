-- Combined migrations 38 to 44 for the Ilm Academy Platform, in order. Run once in the Supabase SQL editor (project: education-platform).
-- Run it only after migrations 1 to 37 are applied (31 to 37 are in combined-migrations-31-37.sql). 39 needs 38, 40 needs 39, 43 needs 33, and 44 needs 25, 32, 33 and 42, so the order below must not change.
-- The editor runs the whole paste as one request, so a failure should leave nothing half-applied; run the check query in docs/DATABASE_MIGRATIONS.md afterwards.

-- ===== 20261120000038_report_cards.sql =====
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

-- ===== 20261120000039_parent_view.sql =====
-- Migration 39: the parent view. A parent or guardian signs in with their own account and sees how their child is doing: attendance, fees and
-- published report cards. It is read only: a parent cannot pay, enrol, message or change anything.
--
-- How a parent is linked: the academy (the owner, a full administrator, or a helper with the "students" scope) creates a one-time code for a
-- student and gives it to the parent, for example on WhatsApp. The parent signs in, enters the code, and the link is made. A code works once
-- and lapses after 14 days. A student can have up to four parents or guardians linked at a time. The academy, or the parent, can end a link at
-- any time. A parent loses sight of a child at once if the student is suspended or removed, or if the academy's plan stops including the view.
--
-- Plan: this is a paid feature. It is on for Growth and Scale and off for Starter; the platform administrator can change it per plan.
--
-- Clients can read nothing from these tables except the academy's own staff, who may list the links. A parent only ever reads through
-- functions that first prove the link is active, so one parent can never reach another family's child.

-- ------------------------------------------------------------------ 1. plan feature flag
alter table public.academy_plans add column parent_view boolean not null default false;
update public.academy_plans set parent_view = true where code in ('growth', 'scale');

-- ------------------------------------------------------------------ 2. tables
create table public.parent_links (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  parent_id uuid references auth.users (id) on delete cascade,
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  relation text not null default 'guardian' check (relation in ('father', 'mother', 'guardian')),
  status text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  claimed_at timestamptz,
  revoked_at timestamptz,
  check (status <> 'active' or parent_id is not null)
);
create index parent_links_student_idx on public.parent_links (academy_id, student_id);
create index parent_links_parent_idx on public.parent_links (parent_id) where status = 'active';
create unique index parent_links_one_active_idx on public.parent_links (academy_id, student_id, parent_id) where status = 'active';

-- Wrong codes entered, so a stranger cannot guess their way in. Nobody reads this table from a client.
create table public.parent_claim_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index parent_claim_attempts_user_idx on public.parent_claim_attempts (user_id, at);

alter table public.parent_links enable row level security;
alter table public.parent_claim_attempts enable row level security;
create policy parent_links_staff_read on public.parent_links for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'students'));
revoke all on public.parent_links, public.parent_claim_attempts from anon, authenticated;
grant select on public.parent_links to authenticated;

-- ------------------------------------------------------------------ 3. internal helpers
-- Is the parent view switched on for this academy right now? Active academy, and a plan that includes it.
create function public.academy_has_parent_view(p_academy uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p.parent_view
    from public.academy_subscriptions s
    join public.academy_plans p on p.id = s.plan_id
    join public.academies a on a.id = s.academy_id
    where s.academy_id = p_academy and a.status = 'active' and a.deleted_at is null
  ), false);
$$;

-- The one place that decides whether the signed-in person may see a child: an active link, the plan, and a student who is still active.
create function public.parent_link_access(p_link uuid) returns table (academy_id uuid, student_id uuid)
language sql stable security definer set search_path = '' as $$
  select l.academy_id, l.student_id
  from public.parent_links l
  where l.id = p_link and l.parent_id = auth.uid() and l.status = 'active'
    and public.academy_has_parent_view(l.academy_id)
    and exists (select 1 from public.memberships m where m.academy_id = l.academy_id and m.user_id = l.student_id and m.role = 'student' and m.status = 'active');
$$;
revoke all on function public.academy_has_parent_view(uuid), public.parent_link_access(uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ 4. linking
create function public.create_parent_link(p_academy uuid, p_student uuid, p_relation text default 'guardian') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_rel text := coalesce(nullif(trim(p_relation), ''), 'guardian');
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea; v_code text; v_i integer; v_try integer := 0; v_n integer; v_row public.parent_links;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'students')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v_rel not in ('father', 'mother', 'guardian') then raise exception 'Choose father, mother or guardian' using errcode = '22023'; end if;
  if not exists (select 1 from public.memberships m where m.academy_id = p_academy and m.user_id = p_student and m.role = 'student' and m.status = 'active') then
    raise exception 'That person is not an active student of this academy' using errcode = 'P0002';
  end if;
  if not (public.is_super_admin() or public.academy_has_parent_view(p_academy)) then
    raise exception 'Your plan does not include the parent view. Upgrade your plan to use it.' using errcode = '53400';
  end if;
  select count(*) into v_n from public.parent_links l
  where l.academy_id = p_academy and l.student_id = p_student and (l.status = 'active' or (l.status = 'pending' and l.expires_at > now()));
  if v_n >= 4 then raise exception 'A student can have up to 4 parents or guardians linked at a time. End one link first.' using errcode = '53400'; end if;

  loop
    v_try := v_try + 1;
    v_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    v_code := '';
    -- bytes 6 and 8 of a uuid carry fixed version bits, so they are skipped; 256 divides evenly by 32, so every letter is equally likely
    foreach v_i in array array[0, 1, 2, 3, 4, 5, 9, 10] loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, v_i) % 32) + 1, 1);
    end loop;
    begin
      insert into public.parent_links (academy_id, student_id, code, relation, created_by) values (p_academy, p_student, v_code, v_rel, auth.uid()) returning * into v_row;
      exit;
    exception when unique_violation then
      if v_try >= 5 then raise; end if;
    end;
  end loop;

  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'parent.code_created', 'parent_link', v_row.id::text, jsonb_build_object('student_id', p_student, 'relation', v_rel));
  return jsonb_build_object('id', v_row.id, 'code', v_row.code, 'expires_at', v_row.expires_at);
end $$;

-- The parent enters the code. Returns the new link's id, or null when the code is not valid (wrong, used, lapsed, or the academy no longer offers it).
create function public.claim_parent_link(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_row public.parent_links; v_recent integer;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  delete from public.parent_claim_attempts a where a.user_id = auth.uid() and a.at < now() - interval '1 hour';
  select count(*) into v_recent from public.parent_claim_attempts a where a.user_id = auth.uid();
  if v_recent >= 8 then raise exception 'Too many wrong codes. Wait an hour, then try again.' using errcode = '53400'; end if;

  select * into v_row from public.parent_links l where l.code = v_code and l.status = 'pending' and l.expires_at > now() for update;
  if not found
     or not public.academy_has_parent_view(v_row.academy_id)
     or not exists (select 1 from public.memberships m where m.academy_id = v_row.academy_id and m.user_id = v_row.student_id and m.role = 'student' and m.status = 'active') then
    insert into public.parent_claim_attempts (user_id) values (auth.uid());
    return null;
  end if;
  if v_row.student_id = auth.uid() then
    raise exception 'This code is for a parent or guardian. You cannot link your own account to yourself.' using errcode = '22023';
  end if;
  if exists (select 1 from public.parent_links l where l.academy_id = v_row.academy_id and l.student_id = v_row.student_id and l.parent_id = auth.uid() and l.status = 'active') then
    raise exception 'You are already linked to this student' using errcode = '23505';
  end if;

  update public.parent_links set parent_id = auth.uid(), status = 'active', claimed_at = now() where id = v_row.id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), v_row.academy_id, 'parent.linked', 'parent_link', v_row.id::text, jsonb_build_object('student_id', v_row.student_id, 'relation', v_row.relation));
  return v_row.id;
end $$;

-- Ends a link or withdraws an unused code. The academy's staff may do it, and so may the parent for their own link.
create function public.revoke_parent_link(p_link uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_row public.parent_links;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into v_row from public.parent_links l where l.id = p_link and l.status <> 'revoked';
  if not found then raise exception 'That link was not found' using errcode = 'P0002'; end if;
  if not (public.is_super_admin() or public.has_scope(v_row.academy_id, 'students') or v_row.parent_id = auth.uid()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.parent_links set status = 'revoked', revoked_at = now() where id = p_link;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), v_row.academy_id, 'parent.link_ended', 'parent_link', p_link::text, jsonb_build_object('student_id', v_row.student_id, 'was', v_row.status));
end $$;

-- ------------------------------------------------------------------ 5. for the academy: who is linked, and the codes still waiting
create function public.parent_link_list(p_academy uuid)
returns table (link_id uuid, student_id uuid, student_name text, parent_id uuid, parent_name text, relation text, status text, code text,
               expires_at timestamptz, claimed_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'students')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select l.id, l.student_id, coalesce(nullif(sp.full_name, ''), 'Student'), l.parent_id, case when l.parent_id is null then null else coalesce(nullif(pp.full_name, ''), 'Parent') end,
         l.relation,
         case when l.status = 'pending' and l.expires_at <= now() then 'expired' else l.status end,
         case when l.status = 'pending' and l.expires_at > now() then l.code end,
         l.expires_at, l.claimed_at, l.created_at
  from public.parent_links l
  left join public.profiles sp on sp.id = l.student_id
  left join public.profiles pp on pp.id = l.parent_id
  where l.academy_id = p_academy and l.status <> 'revoked'
  order by lower(coalesce(nullif(sp.full_name, ''), 'Student')), l.created_at desc
  limit 1000;
end $$;

-- ------------------------------------------------------------------ 6. for the parent
-- The children linked to the signed-in account. "available" is false when the academy's plan or the student's standing means nothing can be shown now.
create function public.my_children()
returns table (link_id uuid, academy_id uuid, academy_name text, academy_slug text, student_id uuid, student_name text, relation text, available boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return query
  select l.id, l.academy_id, a.name, a.slug, l.student_id, coalesce(nullif(pr.full_name, ''), 'Student'), l.relation,
         public.academy_has_parent_view(l.academy_id)
           and exists (select 1 from public.memberships m where m.academy_id = l.academy_id and m.user_id = l.student_id and m.role = 'student' and m.status = 'active')
  from public.parent_links l
  join public.academies a on a.id = l.academy_id and a.deleted_at is null
  left join public.profiles pr on pr.id = l.student_id
  where l.parent_id = auth.uid() and l.status = 'active'
  order by lower(coalesce(nullif(pr.full_name, ''), 'Student')), a.name;
end $$;

create function public.parent_child_attendance(p_link uuid)
returns table (batch_id uuid, batch_name text, held integer, present integer, late integer, absent integer, excused integer, percent integer, next_class timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_academy uuid; v_student uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select x.academy_id, x.student_id into v_academy, v_student from public.parent_link_access(p_link) x;
  if v_academy is null then return; end if;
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
    join public.academy_batches b on b.id = bs.batch_id and b.academy_id = v_academy and b.status <> 'archived'
    left join public.class_attendance a on a.batch_id = b.id and a.student_id = bs.student_id
    where bs.student_id = v_student and bs.status = 'active'
    group by b.id, b.name
  ) t
  order by t.name;
end $$;

create function public.parent_child_fees(p_link uuid)
returns table (fee_id uuid, title text, installment_no integer, installment_of integer, amount_paisa integer, discount_paisa integer, net_paisa integer,
               paid_paisa bigint, pending_paisa bigint, balance_paisa bigint, due_on date, state text, note text)
language plpgsql stable security definer set search_path = '' as $$
declare v_academy uuid; v_student uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select x.academy_id, x.student_id into v_academy, v_student from public.parent_link_access(p_link) x;
  if v_academy is null then return; end if;
  return query
  select r.fee_id, r.title, r.installment_no, r.installment_of, r.amount_paisa, r.discount_paisa, r.net_paisa, r.paid_paisa, r.pending_paisa, r.balance_paisa, r.due_on, r.state, r.note
  from public.fee_rows(v_academy, v_student) r
  where r.state <> 'cancelled'
  order by (r.state = 'paid'), r.due_on, r.installment_no;
end $$;

create function public.parent_child_report_cards(p_link uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_academy uuid; v_student uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select x.academy_id, x.student_id into v_academy, v_student from public.parent_link_access(p_link) x;
  if v_academy is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(public.report_card_json(t.id, v_student) order by t.ends_on desc, t.created_at desc)
    from public.report_terms t
    where t.academy_id = v_academy and t.status = 'published'
      and exists (select 1 from public.report_marks m join public.report_assessments a on a.id = m.assessment_id
                  where a.term_id = t.id and m.student_id = v_student and (m.marks is not null or m.absent))
  ), '[]'::jsonb);
end $$;

revoke execute on function
  public.create_parent_link(uuid, uuid, text), public.claim_parent_link(text), public.revoke_parent_link(uuid), public.parent_link_list(uuid), public.my_children(),
  public.parent_child_attendance(uuid), public.parent_child_fees(uuid), public.parent_child_report_cards(uuid)
from public, anon;
grant execute on function
  public.create_parent_link(uuid, uuid, text), public.claim_parent_link(text), public.revoke_parent_link(uuid), public.parent_link_list(uuid), public.my_children(),
  public.parent_child_attendance(uuid), public.parent_child_fees(uuid), public.parent_child_report_cards(uuid)
to authenticated;

-- ===== 20261120000040_hifz_diary.sql =====
-- Migration 40: the Hifz diary. A Quran teacher records, for each student and each day, the three things a hifz class is built on:
--   sabaq  (the new lesson learnt today),
--   sabqi  (recent revision, the last few days of sabaq),
--   manzil (older revision, the part of the Quran already memorised).
-- Each entry says what was recited (free text, so "Surah Al-Baqarah 1 to 20" and "Para 3, pages 2 to 4" both work), how many lines, how well it
-- went, how many mistakes the teacher corrected, and an optional note. A student has at most one entry per kind per day; saving again the same
-- day replaces it.
--
-- Who reads what: staff with the "classes" scope write and read everything. A student reads only their own diary, through my_hifz(). A parent
-- linked through migration 39 reads their child's diary through parent_child_hifz(), under exactly the same checks as attendance and fees
-- (active link, plan includes the parent view, student still active). Nobody reads the table directly except the academy's staff.
--
-- Needs migration 39 (it reuses parent_link_access).

create table public.hifz_entries (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  entry_date date not null,
  kind text not null check (kind in ('sabaq', 'sabqi', 'manzil')),
  portion text not null check (char_length(portion) between 1 and 120),
  lines integer check (lines between 0 and 999),
  quality text not null default 'good' check (quality in ('excellent', 'good', 'fair', 'weak')),
  mistakes integer check (mistakes between 0 and 99),
  note text check (note is null or char_length(note) <= 300),
  entered_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (academy_id, student_id, entry_date, kind)
);
create index hifz_entries_student_idx on public.hifz_entries (academy_id, student_id, entry_date desc);
create trigger hifz_entries_touch before update on public.hifz_entries for each row execute function public.touch_updated_at();

alter table public.hifz_entries enable row level security;
create policy hifz_entries_staff_read on public.hifz_entries for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'classes'));
revoke all on public.hifz_entries from anon, authenticated;
grant select on public.hifz_entries to authenticated;

-- ---------------------------------------------------------------------------------------------------------------- writes (staff)
-- Save one entry, replacing the one for the same student, day and kind. Returns its id.
create function public.save_hifz_entry(
  p_academy uuid, p_student uuid, p_date date, p_kind text, p_portion text,
  p_lines integer default null, p_quality text default 'good', p_mistakes integer default null, p_note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_portion text := trim(coalesce(p_portion, ''));
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_today date := (now() at time zone 'Asia/Karachi')::date;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_kind is null or p_kind not in ('sabaq', 'sabqi', 'manzil') then raise exception 'Choose sabaq, sabqi or manzil' using errcode = '22023'; end if;
  if p_quality is null or p_quality not in ('excellent', 'good', 'fair', 'weak') then raise exception 'Choose how it went' using errcode = '22023'; end if;
  if v_portion = '' or char_length(v_portion) > 120 then raise exception 'Write what was recited, for example Surah Al-Baqarah 1 to 20 (up to 120 characters)' using errcode = '22023'; end if;
  if p_lines is not null and (p_lines < 0 or p_lines > 999) then raise exception 'Lines must be a number from 0 to 999' using errcode = '22023'; end if;
  if p_mistakes is not null and (p_mistakes < 0 or p_mistakes > 99) then raise exception 'Mistakes must be a number from 0 to 99' using errcode = '22023'; end if;
  if v_note is not null and char_length(v_note) > 300 then raise exception 'Keep the note under 300 characters' using errcode = '22023'; end if;
  if p_date is null or p_date > v_today or p_date < v_today - 365 then raise exception 'Choose a date from the past year, not a day in the future' using errcode = '22023'; end if;
  if not exists (select 1 from public.memberships m where m.academy_id = p_academy and m.user_id = p_student and m.role = 'student' and m.status = 'active') then
    raise exception 'That person is not an active student of this academy' using errcode = 'P0002';
  end if;

  insert into public.hifz_entries (academy_id, student_id, entry_date, kind, portion, lines, quality, mistakes, note, entered_by)
  values (p_academy, p_student, p_date, p_kind, v_portion, p_lines, p_quality, p_mistakes, v_note, auth.uid())
  on conflict (academy_id, student_id, entry_date, kind) do update
    set portion = excluded.portion, lines = excluded.lines, quality = excluded.quality, mistakes = excluded.mistakes, note = excluded.note, entered_by = excluded.entered_by
  returning id into v_id;
  return v_id;
end $$;

create function public.delete_hifz_entry(p_entry uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_academy uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select academy_id into v_academy from public.hifz_entries where id = p_entry;
  if not found then raise exception 'That entry was not found' using errcode = 'P0002'; end if;
  if not (public.is_super_admin() or public.has_scope(v_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  delete from public.hifz_entries where id = p_entry;
end $$;

-- ---------------------------------------------------------------------------------------------------------------- reads
-- Every active student with the last 30 days at a glance. Students with no entry still appear, so the teacher sees who has been missed.
create function public.hifz_overview(p_academy uuid)
returns table (student_id uuid, full_name text, last_entry_on date, last_sabaq_on date, days_30 integer, sabaq_lines_30 integer, weak_30 integer)
language plpgsql stable security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Asia/Karachi')::date;
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select m.user_id, coalesce(nullif(p.full_name, ''), 'Student'),
         max(e.entry_date), max(e.entry_date) filter (where e.kind = 'sabaq'),
         (count(distinct e.entry_date) filter (where e.entry_date > v_today - 30))::integer,
         (coalesce(sum(e.lines) filter (where e.kind = 'sabaq' and e.entry_date > v_today - 30), 0))::integer,
         (count(*) filter (where e.quality = 'weak' and e.entry_date > v_today - 30))::integer
  from public.memberships m
  left join public.profiles p on p.id = m.user_id
  left join public.hifz_entries e on e.academy_id = m.academy_id and e.student_id = m.user_id
  where m.academy_id = p_academy and m.role = 'student' and m.status = 'active'
  group by m.user_id, p.full_name, m.created_at
  order by lower(coalesce(nullif(p.full_name, ''), 'Student')), m.created_at;
end $$;

-- One student's diary for staff, newest first.
create function public.hifz_diary(p_academy uuid, p_student uuid, p_limit integer default 120)
returns table (id uuid, entry_date date, kind text, portion text, lines integer, quality text, mistakes integer, note text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select e.id, e.entry_date, e.kind, e.portion, e.lines, e.quality, e.mistakes, e.note
  from public.hifz_entries e
  where e.academy_id = p_academy and e.student_id = p_student
  order by e.entry_date desc, case e.kind when 'sabaq' then 1 when 'sabqi' then 2 else 3 end
  limit least(greatest(coalesce(p_limit, 120), 1), 400);
end $$;

-- The signed-in student's own diary.
create function public.my_hifz(p_academy uuid, p_limit integer default 120)
returns table (id uuid, entry_date date, kind text, portion text, lines integer, quality text, mistakes integer, note text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.is_academy_student(p_academy) then return; end if;
  return query
  select e.id, e.entry_date, e.kind, e.portion, e.lines, e.quality, e.mistakes, e.note
  from public.hifz_entries e
  where e.academy_id = p_academy and e.student_id = auth.uid()
  order by e.entry_date desc, case e.kind when 'sabaq' then 1 when 'sabqi' then 2 else 3 end
  limit least(greatest(coalesce(p_limit, 120), 1), 400);
end $$;

-- A parent's view of the same diary, under the parent view's checks (active link, plan, student still active).
create function public.parent_child_hifz(p_link uuid, p_limit integer default 120)
returns table (id uuid, entry_date date, kind text, portion text, lines integer, quality text, mistakes integer, note text)
language plpgsql stable security definer set search_path = '' as $$
declare v_academy uuid; v_student uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select x.academy_id, x.student_id into v_academy, v_student from public.parent_link_access(p_link) x;
  if v_academy is null then return; end if;
  return query
  select e.id, e.entry_date, e.kind, e.portion, e.lines, e.quality, e.mistakes, e.note
  from public.hifz_entries e
  where e.academy_id = v_academy and e.student_id = v_student
  order by e.entry_date desc, case e.kind when 'sabaq' then 1 when 'sabqi' then 2 else 3 end
  limit least(greatest(coalesce(p_limit, 120), 1), 400);
end $$;

revoke execute on function
  public.save_hifz_entry(uuid, uuid, date, text, text, integer, text, integer, text), public.delete_hifz_entry(uuid), public.hifz_overview(uuid),
  public.hifz_diary(uuid, uuid, integer), public.my_hifz(uuid, integer), public.parent_child_hifz(uuid, integer)
from public, anon;
grant execute on function
  public.save_hifz_entry(uuid, uuid, date, text, text, integer, text, integer, text), public.delete_hifz_entry(uuid), public.hifz_overview(uuid),
  public.hifz_diary(uuid, uuid, integer), public.my_hifz(uuid, integer), public.parent_child_hifz(uuid, integer)
to authenticated;

-- ===== 20261120000041_recitation.sql =====
-- Migration 41: recitation. A student records themselves reciting in the browser and sends the recording to their teacher. The teacher
-- listens, chooses how it went (excellent, good, fair or weak) and writes feedback. The student is told when the reply is ready, and the
-- academy's staff are told when a recording arrives.
--
-- Where things live: the recording is a file in the private "recitations" bucket, at <academy id>/<student id>/<random>.<ext>. The table
-- holds what it is, how long it is, and the teacher's reply. A student reads only their own recordings, through my_recitations(); staff with
-- the "classes" scope read the academy's through recitation_inbox() and the table itself. Nobody else can see a recording: the bucket is not
-- public, and the storage policy lets a student read their own folder and the academy's class staff read the academy's folder.
--
-- Limits, so one student cannot fill the academy's storage: a recording is at most 10 minutes and 8 MB, a student can have 3 recordings
-- waiting for feedback at once, and at most 100 stored per academy (they delete old ones to send more).

-- Two more kinds of notice.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('announcement', 'class_reminder', 'class_cancelled', 'batch_added', 'fee_new', 'fee_due', 'fee_overdue',
  'payment_received', 'payment_rejected', 'payment_voided', 'payment_submitted', 'admission_new', 'admission_decision', 'general', 'report_card', 'recitation_new', 'recitation_reviewed'));

create table public.recitations (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  audio_path text not null unique check (char_length(audio_path) between 10 and 300),
  seconds integer not null check (seconds between 1 and 600),
  size_bytes integer not null check (size_bytes between 1 and 8388608),
  status text not null default 'submitted' check (status in ('submitted', 'reviewed')),
  rating text check (rating is null or rating in ('excellent', 'good', 'fair', 'weak')),
  feedback text check (feedback is null or char_length(feedback) <= 1000),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'reviewed') = (rating is not null and reviewed_at is not null))
);
create index recitations_inbox_idx on public.recitations (academy_id, status, created_at);
create index recitations_student_idx on public.recitations (academy_id, student_id, created_at desc);
create trigger recitations_touch before update on public.recitations for each row execute function public.touch_updated_at();

alter table public.recitations enable row level security;
create policy recitations_staff_read on public.recitations for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'classes'));
revoke all on public.recitations from anon, authenticated;
grant select on public.recitations to authenticated;

-- ---------------------------------------------------------------------------------------------------------------- storage
-- Object names are <academy_id>/<student_id>/<file>. A student uploads into their own folder of an academy they belong to; they and the
-- academy's class staff read it; a student may remove their own files (a recording they changed their mind about), and the academy's class
-- staff may remove any file of their academy.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('recitations', 'recitations', false, 8388608, array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-m4a', 'audio/aac'])
on conflict (id) do nothing;

create policy recitations_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'recitations' and (storage.foldername(name))[2] = auth.uid()::text
    and public.is_academy_student(((storage.foldername(name))[1])::uuid));
create policy recitations_read on storage.objects for select to authenticated
  using (bucket_id = 'recitations' and ((storage.foldername(name))[2] = auth.uid()::text
    or public.is_super_admin() or public.has_scope(((storage.foldername(name))[1])::uuid, 'classes')));
create policy recitations_delete on storage.objects for delete to authenticated
  using (bucket_id = 'recitations' and ((storage.foldername(name))[2] = auth.uid()::text
    or public.is_super_admin() or public.has_scope(((storage.foldername(name))[1])::uuid, 'classes')));

-- ---------------------------------------------------------------------------------------------------------------- student writes
-- Send a recording to the teacher. The browser has already put the file in storage; this records it and tells the academy.
create function public.submit_recitation(p_academy uuid, p_title text, p_path text, p_seconds integer, p_size integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_title text := trim(coalesce(p_title, ''));
  v_prefix text := p_academy::text || '/' || auth.uid()::text || '/';
  v_id uuid; v_slug text; v_student text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.is_academy_student(p_academy) then raise exception 'Your account at this academy is not active' using errcode = '42501'; end if;
  if v_title = '' or char_length(v_title) > 120 then raise exception 'Write what you recited, for example Surah Al-Mulk, ayah 1 to 10 (up to 120 characters)' using errcode = '22023'; end if;
  if p_seconds is null or p_seconds < 1 or p_seconds > 600 then raise exception 'A recording can be from 1 second to 10 minutes long' using errcode = '22023'; end if;
  if p_size is null or p_size < 1 or p_size > 8388608 then raise exception 'The recording is too large. Keep it under 8 MB.' using errcode = '22023'; end if;
  if p_path is null or left(p_path, char_length(v_prefix)) <> v_prefix or p_path like '%..%' or array_length(string_to_array(p_path, '/'), 1) <> 3
     or not exists (select 1 from storage.objects where bucket_id = 'recitations' and name = p_path) then
    raise exception 'Record your recitation first' using errcode = '22023';
  end if;
  if (select count(*) from public.recitations where academy_id = p_academy and student_id = auth.uid() and status = 'submitted') >= 3 then
    raise exception 'You already have 3 recordings waiting for your teacher. Wait for feedback, or delete one.' using errcode = '55000';
  end if;
  if (select count(*) from public.recitations where academy_id = p_academy and student_id = auth.uid()) >= 100 then
    raise exception 'You have reached the limit of 100 saved recordings. Delete some old ones first.' using errcode = '53400';
  end if;

  insert into public.recitations (academy_id, student_id, title, audio_path, seconds, size_bytes)
  values (p_academy, auth.uid(), v_title, p_path, p_seconds, p_size) returning id into v_id;

  select slug into v_slug from public.academies where id = p_academy;
  select coalesce(nullif(full_name, ''), 'A student') into v_student from public.profiles where id = auth.uid();
  perform public.notify_users(p_academy, array_remove(public.scope_holders(p_academy, 'classes'), auth.uid()), 'recitation_new',
    v_student || ' sent a recitation', v_title, jsonb_build_object('student', v_student, 'title', v_title),
    '/academy/' || v_slug || '/recitations', 'recitation-new:' || v_id, false);
  return v_id;
end $$;

-- ------------------------------------------------------------------------------------------------------- teacher or student writes
-- The teacher's reply. Saving again changes the reply; the student is told only the first time.
create function public.review_recitation(p_id uuid, p_rating text, p_feedback text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.recitations%rowtype; v_feedback text := nullif(trim(coalesce(p_feedback, '')), ''); v_slug text; v_academy text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into r from public.recitations where id = p_id for update;
  if not found or not (public.is_super_admin() or public.has_scope(r.academy_id, 'classes')) then raise exception 'That recording was not found' using errcode = 'P0002'; end if;
  if p_rating is null or p_rating not in ('excellent', 'good', 'fair', 'weak') then raise exception 'Choose how it went' using errcode = '22023'; end if;
  if v_feedback is not null and char_length(v_feedback) > 1000 then raise exception 'Keep the feedback under 1000 characters' using errcode = '22023'; end if;

  update public.recitations set status = 'reviewed', rating = p_rating, feedback = v_feedback, reviewed_by = auth.uid(), reviewed_at = case when r.status = 'reviewed' then r.reviewed_at else now() end
  where id = p_id;

  if r.status = 'submitted' then
    select name into v_academy from public.academies where id = r.academy_id;
    perform public.notify_users(r.academy_id, array[r.student_id], 'recitation_reviewed', 'Your teacher replied to your recitation', r.title,
      jsonb_build_object('title', r.title, 'rating', p_rating, 'academy', v_academy), '/learn/recitations', 'recitation-reviewed:' || r.id, true);
  end if;
end $$;

-- Delete a recording and its row. The student may delete their own; class staff may delete any in their academy. Returns the file's path so
-- the app can remove the file from storage too (the storage policy lets the student, or the academy's class staff, do that).
create function public.delete_recitation(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare r public.recitations%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into r from public.recitations where id = p_id for update;
  if not found or not (r.student_id = auth.uid() or public.is_super_admin() or public.has_scope(r.academy_id, 'classes')) then
    raise exception 'That recording was not found' using errcode = 'P0002';
  end if;
  delete from public.recitations where id = p_id;
  return r.audio_path;
end $$;

-- ---------------------------------------------------------------------------------------------------------------------- reads
-- Staff: recordings still waiting come first, oldest first, so none is left behind; reviewed ones follow, newest first.
create function public.recitation_inbox(p_academy uuid, p_limit integer default 100)
returns table (id uuid, student_id uuid, student_name text, title text, audio_path text, seconds integer, status text, rating text, feedback text, reviewed_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select r.id, r.student_id, coalesce(nullif(p.full_name, ''), 'Student'), r.title, r.audio_path, r.seconds, r.status, r.rating, r.feedback, r.reviewed_at, r.created_at
  from public.recitations r
  left join public.profiles p on p.id = r.student_id
  where r.academy_id = p_academy
  order by (r.status <> 'submitted'), case when r.status = 'submitted' then r.created_at end, r.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 200);
end $$;

-- The signed-in student's own recordings, newest first.
create function public.my_recitations(p_academy uuid, p_limit integer default 100)
returns table (id uuid, title text, audio_path text, seconds integer, status text, rating text, feedback text, reviewed_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.is_academy_student(p_academy) then return; end if;
  return query
  select r.id, r.title, r.audio_path, r.seconds, r.status, r.rating, r.feedback, r.reviewed_at, r.created_at
  from public.recitations r
  where r.academy_id = p_academy and r.student_id = auth.uid()
  order by r.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 200);
end $$;

revoke execute on function
  public.submit_recitation(uuid, text, text, integer, integer), public.review_recitation(uuid, text, text), public.delete_recitation(uuid),
  public.recitation_inbox(uuid, integer), public.my_recitations(uuid, integer)
from public, anon;
grant execute on function
  public.submit_recitation(uuid, text, text, integer, integer), public.review_recitation(uuid, text, text), public.delete_recitation(uuid),
  public.recitation_inbox(uuid, integer), public.my_recitations(uuid, integer)
to authenticated;

-- ===== 20261120000042_enquiries_reviews.sql =====
-- Migration 42: enquiries and reviews.
--
-- Enquiries: a visitor who is not ready to apply (and may not want an account yet) asks the academy a question from its public page. The
-- staff who run admissions see it in an inbox, mark it handled and keep a short note. Because anyone can send one, the database limits it:
-- 30 an hour per academy, 3 a day from the same phone number or email, and at most 1000 kept. The app adds a hidden-field check on top.
--
-- Reviews: a student who has been at the academy for at least a week rates it from 1 to 5 stars and writes a few lines. One review per
-- student per academy (writing again replaces it). It shows on the academy's public page with the student's first name and the academy's
-- reply. The owner and full administrators may reply and may hide a review, but hiding needs a written reason that the student can read, so a
-- bad review cannot be made to vanish quietly. The average and the star counts are worked out only from reviews that are shown.

-- Two more kinds of notice.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('announcement', 'class_reminder', 'class_cancelled', 'batch_added', 'fee_new', 'fee_due', 'fee_overdue',
  'payment_received', 'payment_rejected', 'payment_voided', 'payment_submitted', 'admission_new', 'admission_decision', 'general', 'report_card', 'recitation_new', 'recitation_reviewed',
  'enquiry_new', 'review_new'));

-- ------------------------------------------------------------------------------------------------------------------------ enquiries
create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  course_id uuid references public.courses (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  full_name text not null check (char_length(full_name) between 2 and 120),
  phone text check (phone is null or phone ~ '^\+?[0-9 ()-]{7,20}$'),
  email text check (email is null or (char_length(email) between 5 and 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  message text not null check (char_length(message) between 5 and 1000),
  status text not null default 'new' check (status in ('new', 'handled')),
  note text check (note is null or char_length(note) <= 500),
  handled_by uuid references auth.users (id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (phone is not null or email is not null),
  check ((status = 'handled') = (handled_at is not null))
);
create index enquiries_inbox_idx on public.enquiries (academy_id, status, created_at);
create trigger enquiries_touch before update on public.enquiries for each row execute function public.touch_updated_at();

alter table public.enquiries enable row level security;
create policy enquiries_staff_read on public.enquiries for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'admissions'));
revoke all on public.enquiries from anon, authenticated;
grant select on public.enquiries to authenticated;

-- Anyone may ask. Signed in or not, the question is stored with the contact details they gave.
create function public.submit_enquiry(p_slug text, p_name text, p_phone text, p_email text, p_message text, p_course uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_message text := trim(coalesce(p_message, ''));
  v_digits text; a public.academies%rowtype; v_id uuid; v_course text;
begin
  if char_length(v_name) not between 2 and 120 then raise exception 'Enter your name' using errcode = '22023'; end if;
  if v_phone is null and v_email is null then raise exception 'Enter a phone or WhatsApp number or an email so the academy can reply' using errcode = '22023'; end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'Enter a valid phone or WhatsApp number' using errcode = '22023'; end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then raise exception 'Enter a valid email address' using errcode = '22023'; end if;
  if char_length(v_message) not between 5 and 1000 then raise exception 'Write your question (5 to 1000 characters)' using errcode = '22023'; end if;

  select * into a from public.academies where slug = lower(coalesce(p_slug, '')) and status = 'active' and deleted_at is null;
  if not found or not public.academy_is_live(a.id) then raise exception 'This academy is not taking questions right now' using errcode = '55000'; end if;
  if p_course is not null then
    select title into v_course from public.courses where id = p_course and academy_id = a.id and status = 'published' and deleted_at is null;
    if not found then raise exception 'Course not found' using errcode = 'P0002'; end if;
  end if;

  v_digits := case when v_phone is null then null else regexp_replace(v_phone, '[^0-9]', '', 'g') end;
  if (select count(*) from public.enquiries where academy_id = a.id and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'The academy has had many questions in the last hour. Please try again later, or message them on WhatsApp.' using errcode = '53400';
  end if;
  if (select count(*) from public.enquiries where academy_id = a.id and created_at > now() - interval '1 day'
        and ((v_digits is not null and regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g') = v_digits) or (v_email is not null and email = v_email))) >= 3 then
    raise exception 'You have already sent a few questions today. The academy will reply soon.' using errcode = '53400';
  end if;
  if (select count(*) from public.enquiries where academy_id = a.id) >= 1000 then
    raise exception 'The academy''s question box is full right now. Please message them on WhatsApp.' using errcode = '53400';
  end if;

  insert into public.enquiries (academy_id, course_id, user_id, full_name, phone, email, message)
  values (a.id, p_course, auth.uid(), v_name, v_phone, v_email, v_message) returning id into v_id;

  perform public.notify_users(a.id, array_remove(public.scope_holders(a.id, 'admissions'), auth.uid()), 'enquiry_new',
    'New question from ' || v_name, left(v_message, 200), jsonb_build_object('name', v_name, 'course', v_course),
    '/academy/' || a.slug || '/enquiries', 'enquiry-new:' || v_id, false);
  return v_id;
end $$;

-- Staff: questions still waiting come first, oldest first, so none is left behind; handled ones follow, newest first.
create function public.enquiry_inbox(p_academy uuid, p_limit integer default 100)
returns table (id uuid, full_name text, phone text, email text, message text, course_title text, status text, note text, handled_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'admissions')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select e.id, e.full_name, e.phone, e.email, e.message, c.title, e.status, e.note, e.handled_at, e.created_at
  from public.enquiries e left join public.courses c on c.id = e.course_id
  where e.academy_id = p_academy
  order by (e.status <> 'new'), case when e.status = 'new' then e.created_at end, e.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 200);
end $$;

-- Mark a question handled (or put it back), and keep a short note about what was done.
create function public.handle_enquiry(p_id uuid, p_handled boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.enquiries%rowtype; v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into e from public.enquiries where id = p_id for update;
  if not found or not (public.is_super_admin() or public.has_scope(e.academy_id, 'admissions')) then raise exception 'That question was not found' using errcode = 'P0002'; end if;
  if v_note is not null and char_length(v_note) > 500 then raise exception 'Keep the note under 500 characters' using errcode = '22023'; end if;
  update public.enquiries set
    status = case when coalesce(p_handled, true) then 'handled' else 'new' end,
    note = v_note,
    handled_by = case when coalesce(p_handled, true) then auth.uid() else null end,
    handled_at = case when coalesce(p_handled, true) then coalesce(e.handled_at, now()) else null end
  where id = p_id;
end $$;

create function public.delete_enquiry(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.enquiries%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into e from public.enquiries where id = p_id for update;
  if not found or not (public.is_super_admin() or public.has_scope(e.academy_id, 'admissions')) then raise exception 'That question was not found' using errcode = 'P0002'; end if;
  delete from public.enquiries where id = p_id;
end $$;

-- --------------------------------------------------------------------------------------------------------------------------- reviews
create table public.academy_reviews (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text not null check (char_length(body) between 10 and 600),
  hidden boolean not null default false,
  hidden_reason text check (hidden_reason is null or char_length(hidden_reason) between 5 and 200),
  reply text check (reply is null or char_length(reply) between 1 and 600),
  replied_by uuid references auth.users (id) on delete set null,
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (academy_id, student_id),
  check (hidden = (hidden_reason is not null)),
  check ((reply is null) = (replied_at is null))
);
create index academy_reviews_shown_idx on public.academy_reviews (academy_id, created_at desc) where not hidden;
create trigger academy_reviews_touch before update on public.academy_reviews for each row execute function public.touch_updated_at();

alter table public.academy_reviews enable row level security;
create policy academy_reviews_read on public.academy_reviews for select to authenticated
  using (student_id = auth.uid() or public.is_super_admin() or public.is_academy_staff(academy_id));
revoke all on public.academy_reviews from anon, authenticated;
grant select on public.academy_reviews to authenticated;

-- The student's own state at one academy: whether they may write a review yet, and the review they wrote.
create function public.my_review_state(p_academy uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_since timestamptz; r public.academy_reviews%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select min(m.created_at) into v_since from public.memberships m
    where m.academy_id = p_academy and m.user_id = auth.uid() and m.role = 'student' and m.status = 'active';
  if v_since is null then return null; end if;
  select * into r from public.academy_reviews where academy_id = p_academy and student_id = auth.uid();
  return jsonb_build_object(
    'eligible', v_since <= now() - interval '7 days', 'eligible_from', v_since + interval '7 days',
    'review', case when r.id is null then null else jsonb_build_object(
      'id', r.id, 'rating', r.rating, 'body', r.body, 'hidden', r.hidden, 'hidden_reason', r.hidden_reason,
      'reply', r.reply, 'replied_at', r.replied_at, 'created_at', r.created_at, 'updated_at', r.updated_at) end);
end $$;

-- Write or change the signed-in student's review. A review the academy has hidden stays hidden when it is edited.
create function public.submit_review(p_academy uuid, p_rating integer, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_body text := trim(coalesce(p_body, ''));
  v_id uuid; v_new boolean; v_slug text; v_name text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.is_academy_student(p_academy) then raise exception 'Only students of this academy can review it' using errcode = '42501'; end if;
  if not exists (select 1 from public.memberships m where m.academy_id = p_academy and m.user_id = auth.uid() and m.role = 'student' and m.status = 'active'
                   and m.created_at <= now() - interval '7 days') then
    raise exception 'You can write a review after your first week at this academy' using errcode = '55000';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'Choose a rating from 1 to 5 stars' using errcode = '22023'; end if;
  if char_length(v_body) not between 10 and 600 then raise exception 'Write a few lines about your experience (10 to 600 characters)' using errcode = '22023'; end if;

  insert into public.academy_reviews (academy_id, student_id, rating, body) values (p_academy, auth.uid(), p_rating, v_body)
  on conflict (academy_id, student_id) do update set rating = excluded.rating, body = excluded.body
  returning id, (xmax = 0) into v_id, v_new;

  if v_new then
    select slug into v_slug from public.academies where id = p_academy;
    select coalesce(nullif(split_part(trim(full_name), ' ', 1), ''), 'A student') into v_name from public.profiles where id = auth.uid();
    perform public.notify_users(p_academy,
      (select coalesce(array_agg(m.user_id), '{}'::uuid[]) from public.memberships m
        where m.academy_id = p_academy and m.status = 'active' and (m.role = 'academy_owner' or (m.role = 'academy_admin' and m.scopes is null))),
      'review_new', coalesce(v_name, 'A student') || ' left a review', left(v_body, 200),
      jsonb_build_object('name', coalesce(v_name, 'A student'), 'rating', p_rating), '/academy/' || v_slug || '/reviews', 'review-new:' || v_id, false);
  end if;
  return v_id;
end $$;

create function public.delete_my_review(p_academy uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  delete from public.academy_reviews where academy_id = p_academy and student_id = auth.uid();
  if not found then raise exception 'You have not written a review here' using errcode = 'P0002'; end if;
end $$;

-- Owner and full administrators: every review including hidden ones, newest first.
create function public.review_inbox(p_academy uuid, p_limit integer default 100)
returns table (id uuid, student_name text, rating smallint, body text, hidden boolean, hidden_reason text, reply text, replied_at timestamptz, created_at timestamptz, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select r.id, coalesce(nullif(p.full_name, ''), 'Student'), r.rating, r.body, r.hidden, r.hidden_reason, r.reply, r.replied_at, r.created_at, r.updated_at
  from public.academy_reviews r left join public.profiles p on p.id = r.student_id
  where r.academy_id = p_academy
  order by r.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 200);
end $$;

-- The academy's public reply. An empty reply removes it.
create function public.reply_to_review(p_id uuid, p_reply text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.academy_reviews%rowtype; v_reply text := nullif(trim(coalesce(p_reply, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into r from public.academy_reviews where id = p_id for update;
  if not found or not (public.is_super_admin() or public.is_academy_staff(r.academy_id)) then raise exception 'That review was not found' using errcode = 'P0002'; end if;
  if v_reply is not null and char_length(v_reply) > 600 then raise exception 'Keep the reply under 600 characters' using errcode = '22023'; end if;
  update public.academy_reviews set reply = v_reply, replied_by = case when v_reply is null then null else auth.uid() end,
    replied_at = case when v_reply is null then null else now() end where id = p_id;
end $$;

-- Hide a review from the public page (with a reason the student can read) or show it again.
create function public.set_review_hidden(p_id uuid, p_hidden boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.academy_reviews%rowtype; v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into r from public.academy_reviews where id = p_id for update;
  if not found or not (public.is_super_admin() or public.is_academy_staff(r.academy_id)) then raise exception 'That review was not found' using errcode = 'P0002'; end if;
  if coalesce(p_hidden, false) then
    if v_reason is null or char_length(v_reason) not between 5 and 200 then
      raise exception 'Write the reason for hiding this review (5 to 200 characters). The student can read it.' using errcode = '22023';
    end if;
    update public.academy_reviews set hidden = true, hidden_reason = v_reason where id = p_id;
  else
    update public.academy_reviews set hidden = false, hidden_reason = null where id = p_id;
  end if;
end $$;

-- What the academy's public page shows: the average, how many reviews gave each number of stars, and the latest shown reviews.
-- Only reviews that are not hidden are counted. Each carries the student's first name only.
create function public.public_reviews(p_slug text, p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a_id uuid; v_count integer; v_avg numeric;
begin
  select id into a_id from public.academies where slug = lower(coalesce(p_slug, '')) and status = 'active' and deleted_at is null;
  if a_id is null then return null; end if;
  select count(*), round(avg(rating)::numeric, 1) into v_count, v_avg from public.academy_reviews where academy_id = a_id and not hidden;
  return jsonb_build_object(
    'count', v_count, 'average', v_avg,
    'stars', (select jsonb_build_object('1', count(*) filter (where rating = 1), '2', count(*) filter (where rating = 2), '3', count(*) filter (where rating = 3),
                                        '4', count(*) filter (where rating = 4), '5', count(*) filter (where rating = 5))
              from public.academy_reviews where academy_id = a_id and not hidden),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'rating', x.rating, 'body', x.body, 'name', x.name, 'created_at', x.created_at, 'reply', x.reply, 'replied_at', x.replied_at)
                       order by x.created_at desc)
      from (select r.id, r.rating, r.body, r.created_at, r.reply, r.replied_at, coalesce(nullif(split_part(trim(p.full_name), ' ', 1), ''), 'Student') as name
            from public.academy_reviews r left join public.profiles p on p.id = r.student_id
            where r.academy_id = a_id and not r.hidden
            order by r.created_at desc limit least(greatest(coalesce(p_limit, 20), 1), 50)) x), '[]'::jsonb));
end $$;

revoke execute on function
  public.submit_enquiry(text, text, text, text, text, uuid), public.enquiry_inbox(uuid, integer), public.handle_enquiry(uuid, boolean, text), public.delete_enquiry(uuid),
  public.my_review_state(uuid), public.submit_review(uuid, integer, text), public.delete_my_review(uuid), public.review_inbox(uuid, integer),
  public.reply_to_review(uuid, text), public.set_review_hidden(uuid, boolean, text), public.public_reviews(text, integer)
from public, anon;
grant execute on function public.submit_enquiry(text, text, text, text, text, uuid), public.public_reviews(text, integer) to anon, authenticated;
grant execute on function
  public.enquiry_inbox(uuid, integer), public.handle_enquiry(uuid, boolean, text), public.delete_enquiry(uuid),
  public.my_review_state(uuid), public.submit_review(uuid, integer, text), public.delete_my_review(uuid), public.review_inbox(uuid, integer),
  public.reply_to_review(uuid, text), public.set_review_hidden(uuid, boolean, text)
to authenticated;

-- ===== 20261120000043_discount_codes.sql =====
-- Migration 43: discount codes. An academy makes codes (for example SIBLING10: 10% off, or EID500: Rs 500 off), optionally for one
-- course, with an end date and a limit on how many students may use it. A student who has been given a code types it on their fees
-- page and the discount is applied to the fee. The academy sees every use.
--
-- This changes what a student owes, so the rules are strict and live in the database:
--   * A code only ever lowers a fee that has not been touched yet: no discount on it already and no payment sent or approved.
--   * A code applies to a whole charge at once (all the instalments of one fee), so a student cannot use one code on one instalment
--     and again on the next.
--   * One student can use one code once, and a charge can carry one code.
--   * A fee is never made free: at least Rs 1 is left on each instalment.
--   * The academy's fee staff (owner, full administrators, the "fees" scope) make and manage codes. A code cannot be deleted once
--     used (turn it off instead), so the record of who got what stays.
-- Clients can only read what they are allowed to see; every change goes through a function.

-- ----------------------------------------------------------------------------------------------------------------- tables
create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9]{4,20}$'),
  label text not null check (char_length(label) between 2 and 80),
  kind text not null check (kind in ('percent', 'fixed')),
  value integer not null check (value > 0),
  course_id uuid references public.courses (id) on delete cascade,   -- a code for one course goes with that course; it never turns into a code for everything
  valid_until date,
  max_redemptions integer check (max_redemptions is null or max_redemptions between 1 and 100000),
  active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A percentage can be 1 to 99 (never the whole fee); a fixed amount is Rs 1 to Rs 5,000,000, stored in paisa.
  check ((kind = 'percent' and value between 1 and 99) or (kind = 'fixed' and value between 100 and 500000000)),
  unique (academy_id, code)
);
create index coupons_academy_idx on public.coupons (academy_id, created_at desc);
create trigger coupons_touch before update on public.coupons for each row execute function public.touch_updated_at();

create table public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons (id) on delete cascade,
  academy_id uuid not null references public.academies (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  charge_id uuid not null,                       -- the charge (student_fees.charge_id) the discount was applied to
  fees_count integer not null check (fees_count >= 1),
  discount_paisa integer not null check (discount_paisa > 0),
  created_at timestamptz not null default now(),
  unique (coupon_id, student_id),                -- one student, one use of a code
  unique (student_id, charge_id)                 -- one code on one charge
);
create index coupon_redemptions_academy_idx on public.coupon_redemptions (academy_id, created_at desc);

alter table public.coupons enable row level security;
alter table public.coupon_redemptions enable row level security;
create policy coupons_read on public.coupons for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'fees'));
create policy coupon_redemptions_read on public.coupon_redemptions for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'fees'));
revoke all on public.coupons, public.coupon_redemptions from anon, authenticated;
grant select on public.coupons, public.coupon_redemptions to authenticated;

-- ---------------------------------------------------------------------------------------------------------------- helpers
-- How many times a code stands: uses whose charge was later cancelled no longer count. (Defined first: coupon_state calls it.)
create function public.coupon_used(p_coupon uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.coupon_redemptions r
  where r.coupon_id = p_coupon and exists (
    select 1 from public.student_fees f where f.charge_id = r.charge_id and f.student_id = r.student_id and f.cancelled_at is null);
$$;

-- Is this code usable right now (on, not past its date, not used up)? No permission check: callers add it.
create function public.coupon_state(c public.coupons)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when not c.active then 'off'
    when c.valid_until is not null and c.valid_until < public.local_today() then 'expired'
    when c.max_redemptions is not null and public.coupon_used(c.id) >= c.max_redemptions then 'used_up'
    else 'active' end;
$$;
revoke all on function public.coupon_state(public.coupons), public.coupon_used(uuid) from public, anon, authenticated;

-- --------------------------------------------------------------------------------------------------------------- staff side
create function public.create_coupon(
  p_academy uuid, p_code text, p_label text, p_kind text, p_value integer, p_course uuid default null, p_valid_until date default null, p_max integer default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_code text := upper(regexp_replace(coalesce(p_code, ''), '[[:space:]-]', '', 'g')); v_label text := nullif(trim(coalesce(p_label, '')), ''); v_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v_code !~ '^[A-Z0-9]{4,20}$' then raise exception 'The code must be 4 to 20 letters and numbers, with no spaces' using errcode = '22023'; end if;
  if v_label is null or char_length(v_label) not between 2 and 80 then raise exception 'Give the code a name of 2 to 80 characters' using errcode = '22023'; end if;
  if p_kind not in ('percent', 'fixed') then raise exception 'Choose a percentage or a fixed amount' using errcode = '22023'; end if;
  if p_kind = 'percent' and (p_value is null or p_value not between 1 and 99) then raise exception 'A percentage must be between 1 and 99' using errcode = '22023'; end if;
  if p_kind = 'fixed' and (p_value is null or p_value not between 100 and 500000000) then raise exception 'The amount must be between Rs 1 and Rs 5,000,000' using errcode = '22023'; end if;
  if p_valid_until is not null and p_valid_until < public.local_today() then raise exception 'The end date has already passed' using errcode = '22023'; end if;
  if p_max is not null and p_max not between 1 and 100000 then raise exception 'The number of uses must be between 1 and 100,000' using errcode = '22023'; end if;
  if p_course is not null and not exists (select 1 from public.courses where id = p_course and academy_id = p_academy and deleted_at is null) then
    raise exception 'That course does not belong to this academy' using errcode = '22023';
  end if;
  if (select count(*) from public.coupons where academy_id = p_academy) >= 200 then raise exception 'You can keep up to 200 codes. Delete ones you no longer need.' using errcode = '53400'; end if;
  if exists (select 1 from public.coupons where academy_id = p_academy and code = v_code) then raise exception 'You already have a code %', v_code using errcode = '23505'; end if;
  insert into public.coupons (academy_id, code, label, kind, value, course_id, valid_until, max_redemptions, created_by)
  values (p_academy, v_code, v_label, p_kind, p_value, p_course, p_valid_until, p_max, auth.uid()) returning id into v_id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'coupon.created', 'coupon', v_id::text, jsonb_build_object('code', v_code, 'kind', p_kind, 'value', p_value));
  return v_id;
end $$;

create function public.set_coupon_active(p_coupon uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.coupons%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into c from public.coupons where id = p_coupon for update;
  if not found or not (public.is_super_admin() or public.has_scope(c.academy_id, 'fees')) then raise exception 'That code was not found' using errcode = 'P0002'; end if;
  update public.coupons set active = coalesce(p_active, false) where id = p_coupon;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), c.academy_id, case when coalesce(p_active, false) then 'coupon.on' else 'coupon.off' end, 'coupon', p_coupon::text, jsonb_build_object('code', c.code));
end $$;

-- A code that nobody used can be deleted. One that has been used stays (turn it off), so the record of who got what is kept.
create function public.delete_coupon(p_coupon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.coupons%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into c from public.coupons where id = p_coupon for update;
  if not found or not (public.is_super_admin() or public.has_scope(c.academy_id, 'fees')) then raise exception 'That code was not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.coupon_redemptions where coupon_id = p_coupon) then
    raise exception 'This code has been used, so it cannot be deleted. Turn it off instead.' using errcode = '55000';
  end if;
  delete from public.coupons where id = p_coupon;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), c.academy_id, 'coupon.deleted', 'coupon', p_coupon::text, jsonb_build_object('code', c.code));
end $$;

-- Every code of an academy with how it is doing. Newest first.
create function public.coupon_list(p_academy uuid)
returns table (id uuid, code text, label text, kind text, value integer, course_id uuid, course_title text, valid_until date, max_redemptions integer,
               active boolean, state text, used integer, given_paisa bigint, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select c.id, c.code, c.label, c.kind, c.value, c.course_id, k.title, c.valid_until, c.max_redemptions, c.active, public.coupon_state(c), public.coupon_used(c.id),
         coalesce((select sum(r.discount_paisa) from public.coupon_redemptions r where r.coupon_id = c.id and exists (
           select 1 from public.student_fees f where f.charge_id = r.charge_id and f.student_id = r.student_id and f.cancelled_at is null)), 0)::bigint,
         c.created_at
  from public.coupons c left join public.courses k on k.id = c.course_id
  where c.academy_id = p_academy
  order by c.created_at desc;
end $$;

-- Who used codes: the latest uses at an academy, with the student's name and what they saved.
create function public.coupon_uses(p_academy uuid, p_limit integer default 100)
returns table (id uuid, code text, label text, student_name text, charge_title text, fees_count integer, discount_paisa integer, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select r.id, c.code, c.label, coalesce(nullif(pr.full_name, ''), 'Student'),
         (select f.title from public.student_fees f where f.charge_id = r.charge_id and f.student_id = r.student_id order by f.installment_no limit 1),
         r.fees_count, r.discount_paisa, r.created_at
  from public.coupon_redemptions r
  join public.coupons c on c.id = r.coupon_id
  left join public.profiles pr on pr.id = r.student_id
  where r.academy_id = p_academy
  order by r.created_at desc
  limit greatest(1, least(coalesce(p_limit, 100), 500));
end $$;

-- --------------------------------------------------------------------------------------------------------------- student side
-- Does this academy have a code a student could use right now? The fees page only shows the "discount code" box when it does.
create function public.coupons_open(p_academy uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then return false; end if;
  if not public.is_academy_student(p_academy) then return false; end if;
  return exists (select 1 from public.coupons c where c.academy_id = p_academy and public.coupon_state(c) = 'active');
end $$;

-- A student applies a code to one of their fees. It is applied to every instalment of that charge together. Returns what it saved.
create function public.redeem_coupon(p_fee uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[[:space:]-]', '', 'g'));
  f public.student_fees%rowtype; c public.coupons%rowtype; r record;
  v_total integer; v_sum integer := 0; v_given integer := 0; v_disc integer; v_n integer := 0; v_left integer; v_cap integer;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into f from public.student_fees where id = p_fee and student_id = auth.uid();
  if not found then raise exception 'Fee not found' using errcode = 'P0002'; end if;
  if f.cancelled_at is not null then raise exception 'This fee was cancelled' using errcode = '55000'; end if;
  if not public.is_academy_student(f.academy_id) then raise exception 'Only students of this academy can use its codes' using errcode = '42501'; end if;
  if v_code !~ '^[A-Z0-9]{4,20}$' then raise exception 'That code is not valid or has expired' using errcode = 'P0002'; end if;

  select * into c from public.coupons where academy_id = f.academy_id and code = v_code for update;
  if not found or public.coupon_state(c) <> 'active' then raise exception 'That code is not valid or has expired' using errcode = 'P0002'; end if;
  if c.course_id is not null and f.course_id is distinct from c.course_id then raise exception 'That code is for a different course, so it does not apply to this fee' using errcode = '55000'; end if;
  if exists (select 1 from public.coupon_redemptions where coupon_id = c.id and student_id = auth.uid()) then raise exception 'You have already used this code' using errcode = '23505'; end if;
  if exists (select 1 from public.coupon_redemptions where student_id = auth.uid() and charge_id = f.charge_id) then raise exception 'A discount code has already been used on this fee' using errcode = '23505'; end if;

  -- Lock every instalment of the charge, and refuse if any has a discount or a payment: ask the academy to adjust it instead.
  perform 1 from public.student_fees x where x.charge_id = f.charge_id and x.student_id = auth.uid() for update;
  if exists (select 1 from public.student_fees x where x.charge_id = f.charge_id and x.student_id = auth.uid() and x.cancelled_at is null and x.discount_paisa > 0) then
    raise exception 'This fee already has a discount' using errcode = '55000';
  end if;
  if exists (select 1 from public.fee_payments p join public.student_fees x on x.id = p.fee_id
             where x.charge_id = f.charge_id and x.student_id = auth.uid() and x.cancelled_at is null and p.status in ('pending', 'approved')) then
    raise exception 'A payment has already been sent on this fee, so a code cannot be added now. Ask your academy.' using errcode = '55000';
  end if;

  select coalesce(sum(x.amount_paisa), 0) into v_total from public.student_fees x where x.charge_id = f.charge_id and x.student_id = auth.uid() and x.cancelled_at is null;
  select count(*) into v_left from public.student_fees x where x.charge_id = f.charge_id and x.student_id = auth.uid() and x.cancelled_at is null;
  if v_left = 0 or v_total < 200 then raise exception 'This fee is too small to take a discount' using errcode = '55000'; end if;

  for r in select x.id, x.amount_paisa from public.student_fees x
           where x.charge_id = f.charge_id and x.student_id = auth.uid() and x.cancelled_at is null order by x.installment_no loop
    v_n := v_n + 1;
    v_cap := r.amount_paisa - 100;                                   -- at least Rs 1 stays on every instalment
    if c.kind = 'percent' then
      v_disc := round(r.amount_paisa::numeric * c.value / 100)::integer;
    elsif v_n < v_left then
      v_disc := round(c.value::numeric * r.amount_paisa / v_total)::integer;   -- a fixed amount is shared out in proportion; the last takes the rest
      v_sum := v_sum + v_disc;
    else
      v_disc := c.value - v_sum;
    end if;
    v_disc := greatest(least(v_disc, v_cap), 0);
    if v_disc > 0 then
      update public.student_fees set discount_paisa = v_disc, discount_note = left('Code ' || c.code || ': ' || c.label, 140) where id = r.id;
      v_given := v_given + v_disc;
    end if;
  end loop;
  if v_given <= 0 then raise exception 'This fee is too small to take a discount' using errcode = '55000'; end if;

  insert into public.coupon_redemptions (coupon_id, academy_id, student_id, charge_id, fees_count, discount_paisa)
  values (c.id, f.academy_id, auth.uid(), f.charge_id, v_left, v_given);
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), f.academy_id, 'coupon.redeemed', 'coupon', c.id::text, jsonb_build_object('code', c.code, 'charge_id', f.charge_id, 'discount_paisa', v_given));
  return jsonb_build_object('discount_paisa', v_given, 'code', c.code, 'label', c.label);
end $$;

revoke all on function public.create_coupon(uuid, text, text, text, integer, uuid, date, integer), public.set_coupon_active(uuid, boolean), public.delete_coupon(uuid),
  public.coupon_list(uuid), public.coupon_uses(uuid, integer), public.coupons_open(uuid), public.redeem_coupon(uuid, text) from public, anon;
grant execute on function public.create_coupon(uuid, text, text, text, integer, uuid, date, integer), public.set_coupon_active(uuid, boolean), public.delete_coupon(uuid),
  public.coupon_list(uuid), public.coupon_uses(uuid, integer), public.coupons_open(uuid), public.redeem_coupon(uuid, text) to authenticated;

-- ===== 20261120000044_academy_insights.sql =====
-- Migration 44: academy insights. One read-only function that gathers the numbers an owner needs to run the academy, in one place:
-- how many students and enrolments joined each week, how applications and questions are coming in and how fast they are answered,
-- how well classes are attended week by week and batch by batch, which students have missed most of their recent classes, how the
-- fees are going (collected this month against last, what is overdue), and the average of the students' reviews.
--
-- It reads only what already exists (migrations 25, 32, 33 and 42) and stores nothing, so there is nothing to keep in step and
-- nothing a student or visitor could change. It is for the owner and full administrators only: the figures cover every area, and
-- the "students to check on" list names people. Limited helpers and teachers see their own areas elsewhere.
-- Weeks start on Monday and follow Pakistan time (the same clock the fees use).
--
-- Honest limits: the platform does not record who visits an academy's public page, so there are no visitor or conversion figures.
-- Attendance counts only classes where the teacher marked it; an excused absence is left out of the rate.

create function public.academy_insights(p_academy uuid, p_weeks integer default 12) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_weeks integer := greatest(4, least(coalesce(p_weeks, 12), 26));
  v_today date := public.local_today();
  v_first date := date_trunc('week', v_today::timestamp)::date - 7 * (v_weeks - 1);
  v_from timestamptz := v_first::timestamp at time zone 'Asia/Karachi';
  v_90 timestamptz := (v_today - 89)::timestamp at time zone 'Asia/Karachi';
  v_8w timestamptz := (v_today - 55)::timestamp at time zone 'Asia/Karachi';
  r jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.academies where id = p_academy and deleted_at is null) then raise exception 'Academy not found' using errcode = 'P0002'; end if;

  select jsonb_build_object(
    'today', v_today,
    'students_now', (select count(*) from public.memberships where academy_id = p_academy and role = 'student' and status = 'active'),

    -- One row per week, oldest first, with a zero for a quiet week.
    'weeks', (
      select jsonb_agg(jsonb_build_object(
               'week', w.d, 'students', coalesce(s.n, 0), 'enrolments', coalesce(e.n, 0), 'applications', coalesce(a.n, 0),
               'questions', coalesce(q.n, 0), 'marked', coalesce(t.marked, 0), 'present', coalesce(t.present, 0)) order by w.d)
      from (select (v_first + 7 * g)::date as d from generate_series(0, v_weeks - 1) g) w
      left join (select date_trunc('week', m.created_at at time zone 'Asia/Karachi')::date as d, count(*) as n
                 from public.memberships m where m.academy_id = p_academy and m.role = 'student' and m.created_at >= v_from group by 1) s on s.d = w.d
      left join (select date_trunc('week', x.enrolled_at at time zone 'Asia/Karachi')::date as d, count(*) as n
                 from public.enrollments x join public.courses c on c.id = x.course_id
                 where c.academy_id = p_academy and x.enrolled_at >= v_from group by 1) e on e.d = w.d
      left join (select date_trunc('week', x.created_at at time zone 'Asia/Karachi')::date as d, count(*) as n
                 from public.admissions x where x.academy_id = p_academy and x.created_at >= v_from group by 1) a on a.d = w.d
      left join (select date_trunc('week', x.created_at at time zone 'Asia/Karachi')::date as d, count(*) as n
                 from public.enquiries x where x.academy_id = p_academy and x.created_at >= v_from group by 1) q on q.d = w.d
      left join (select date_trunc('week', s2.starts_at at time zone 'Asia/Karachi')::date as d, count(*) as marked,
                        count(*) filter (where x.status in ('present', 'late')) as present
                 from public.class_attendance x join public.class_sessions s2 on s2.id = x.session_id
                 where x.academy_id = p_academy and x.status <> 'excused' and s2.starts_at >= v_from group by 1) t on t.d = w.d),

    -- What became of the applications that arrived in the last 90 days (their state now), and how long a decision took.
    'applications', (
      select jsonb_build_object(
               'received', count(*), 'waiting', count(*) filter (where status = 'new'), 'contacted', count(*) filter (where status = 'contacted'),
               'approved', count(*) filter (where status = 'approved'), 'rejected', count(*) filter (where status = 'rejected'),
               'withdrawn', count(*) filter (where status = 'withdrawn'),
               'median_hours', round((percentile_cont(0.5) within group (order by extract(epoch from (decided_at - created_at)) / 3600.0)
                                      filter (where status in ('approved', 'rejected') and decided_at is not null))::numeric, 1))
      from public.admissions where academy_id = p_academy and created_at >= v_90),

    -- Anything that has been waiting more than three days for a reply.
    'waiting', jsonb_build_object(
      'applications', (select count(*) from public.admissions where academy_id = p_academy and status = 'new' and created_at < now() - interval '3 days'),
      'questions', (select count(*) from public.enquiries where academy_id = p_academy and status = 'new' and created_at < now() - interval '3 days')),

    -- Attendance by batch over the last eight weeks, lowest first, so the batches that need attention come first.
    'batches', (
      select coalesce(jsonb_agg(b order by (b ->> 'rate')::numeric, b ->> 'name'), '[]'::jsonb) from (
        select jsonb_build_object(
                 'id', ab.id, 'name', ab.name, 'course', k.title, 'status', ab.status,
                 'students', (select count(*) from public.batch_students bs where bs.batch_id = ab.id and bs.status = 'active'),
                 'classes', count(distinct s2.id), 'marked', count(*),
                 'present', count(*) filter (where x.status in ('present', 'late')),
                 'rate', round(100.0 * count(*) filter (where x.status in ('present', 'late')) / count(*), 0)) as b
        from public.class_attendance x
        join public.class_sessions s2 on s2.id = x.session_id
        join public.academy_batches ab on ab.id = x.batch_id
        left join public.courses k on k.id = ab.course_id
        where x.academy_id = p_academy and x.status <> 'excused' and s2.starts_at >= v_8w and ab.status <> 'archived'
        group by ab.id, ab.name, ab.status, k.title
        order by count(*) filter (where x.status in ('present', 'late')) * 1.0 / count(*), ab.name
        limit 30) z),

    -- Students who were absent from three or more of their last five marked classes in a batch (within eight weeks), with any overdue fees.
    'check_in', (
      select coalesce(jsonb_agg(c order by (c ->> 'absent')::int desc, c ->> 'name'), '[]'::jsonb) from (
        select jsonb_build_object(
                 'student_id', l.student_id, 'name', coalesce(nullif(pr.full_name, ''), 'A student'), 'batch', ab.name,
                 'absent', l.absent, 'of', l.total,
                 'overdue_paisa', coalesce((select sum(f.balance_paisa) from public.fee_rows(p_academy, l.student_id) f where f.state = 'overdue'), 0)) as c
        from (
          select z.student_id, z.batch_id, count(*) filter (where z.status = 'absent') as absent, count(*) as total
          from (
            select x.student_id, x.batch_id, x.status,
                   row_number() over (partition by x.student_id, x.batch_id order by s2.starts_at desc) as rn
            from public.class_attendance x
            join public.class_sessions s2 on s2.id = x.session_id
            where x.academy_id = p_academy and x.status <> 'excused' and s2.starts_at >= v_8w) z
          where z.rn <= 5
          group by z.student_id, z.batch_id
          having count(*) >= 3 and count(*) filter (where z.status = 'absent') >= 3) l
        join public.academy_batches ab on ab.id = l.batch_id and ab.status <> 'archived'
        join public.batch_students bs on bs.batch_id = l.batch_id and bs.student_id = l.student_id and bs.status = 'active'
        join public.memberships m on m.academy_id = p_academy and m.user_id = l.student_id and m.role = 'student' and m.status = 'active'
        left join public.profiles pr on pr.id = l.student_id
        limit 25) y),

    -- Fees: what came in over the last 30 days against the 30 before, and what is overdue now.
    'fees', jsonb_build_object(
      'collected_30d', (select coalesce(sum(p.amount_paisa), 0) from public.fee_payments p
                        where p.academy_id = p_academy and p.status = 'approved' and p.paid_on > v_today - 30 and p.paid_on <= v_today),
      'collected_prev_30d', (select coalesce(sum(p.amount_paisa), 0) from public.fee_payments p
                             where p.academy_id = p_academy and p.status = 'approved' and p.paid_on > v_today - 60 and p.paid_on <= v_today - 30),
      'overdue_paisa', (select coalesce(sum(f.balance_paisa), 0) from public.fee_rows(p_academy) f where f.state = 'overdue'),
      'overdue_fees', (select count(*) from public.fee_rows(p_academy) f where f.state = 'overdue'),
      'overdue_students', (select count(distinct f.student_id) from public.fee_rows(p_academy) f where f.state = 'overdue')),

    -- The students' own reviews (hidden ones left out).
    'reviews', (select jsonb_build_object('count', count(*), 'average', round(avg(rating)::numeric, 1))
                from public.academy_reviews where academy_id = p_academy and not hidden)
  ) into r;
  return r;
end $$;

revoke all on function public.academy_insights(uuid, integer) from public, anon;
grant execute on function public.academy_insights(uuid, integer) to authenticated;
