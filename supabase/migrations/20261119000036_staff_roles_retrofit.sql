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
