-- Migration 60 for the Ilm Academy Platform: several students on one email address (a family). Run once in the Supabase SQL editor.
-- Run it only after migrations 1 to 59 are applied. It adds one table (family_learners) and four functions that let the academy add a
-- child, husband or wife, parent, brother or sister as their own student on a family's email, and it re-creates the email-sending
-- function so mail for such a person reaches the family. No existing row is changed or deleted.
-- Safe to run twice.

-- ===== 20261229000060_family_learners.sql =====
-- Migration 60: several learners on one email address (a family).
--
-- Until now a student was one sign-in account, found by its email address. Adding a second person on an email that already belonged to a
-- student (a child, a husband or wife, a parent, a brother or sister) touched the first person's account instead and created nobody, yet
-- the dashboard said the new person had joined. This migration lets the academy add each family member as their own student:
--
--   * public.family_learners   one row per family member added this way: whose email it is, and how they are related
--   * add_family_learner()     creates the learner (its own learner record, enrolment, batch, attendance, fees and report cards all
--                              work as for any student) and links them to the family's email
--   * students_sharing_email() tells the Add a student form who already uses an email address, so it can ask "same person, or someone
--                              else on this email?" before anything is created
--   * academy_family_learners() lets the Students list show each learner's relation and the family email
--   * notify_users()           an email meant for a family learner is sent to the family's email address, with their first name in
--                              front of the subject, so two children on one inbox can be told apart
--
-- A family learner is a managed record: it has no password and no usable email address of its own (the placeholder address ends in
-- .invalid, which can never receive mail) and it is blocked from signing in. The family's own account is unchanged. Nothing is deleted.
-- Safe to run twice.

-- ------------------------------------------------------------------ 1. who belongs to which family email
create table if not exists public.family_learners (
  learner_id uuid primary key references auth.users (id) on delete cascade,
  academy_id uuid not null references public.academies (id) on delete cascade,
  owner_email text not null check (owner_email = lower(owner_email)),
  relation text not null check (relation in ('child', 'spouse', 'parent', 'sibling', 'other')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists family_learners_owner_idx on public.family_learners (academy_id, owner_email);
alter table public.family_learners enable row level security;
-- No policy on purpose: the table is read and written only by the functions below (definer rights, with their own permission check).
revoke all on public.family_learners from public, anon, authenticated;

-- ------------------------------------------------------------------ 2. the managed learner record
-- Inserts one row into auth.users. The table has many columns on a real Supabase project and a few more in some versions, so the
-- optional ones are added only where they exist. The token columns are empty text, not NULL: the sign-in service cannot read a NULL
-- there, and that would break the Users page of the dashboard for everyone.
create or replace function public.create_managed_learner(p_name text, p_alias text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_cols text[] := array['id', 'email', 'email_confirmed_at', 'raw_user_meta_data'];
  v_vals text[] := array[
    quote_literal(v_id::text) || '::uuid', quote_literal(p_alias), 'now()',
    quote_literal(jsonb_build_object('full_name', p_name, 'managed_learner', true)::text) || '::jsonb'
  ];
  v_extra constant jsonb := jsonb_build_object(
    'aud', quote_literal('authenticated'),
    'role', quote_literal('authenticated'),
    'instance_id', quote_literal('00000000-0000-0000-0000-000000000000') || '::uuid',
    'encrypted_password', quote_literal(''),
    'raw_app_meta_data', quote_literal('{"provider":"email","providers":["email"],"managed_learner":true}') || '::jsonb',
    'created_at', 'now()',
    'updated_at', 'now()',
    'confirmation_token', quote_literal(''),
    'recovery_token', quote_literal(''),
    'email_change_token_new', quote_literal(''),
    'email_change', quote_literal(''),
    'email_change_token_current', quote_literal(''),
    'phone_change', quote_literal(''),
    'phone_change_token', quote_literal(''),
    'reauthentication_token', quote_literal(''),
    'banned_until', 'now() + interval ''100 years'''
  );
  c text; e text;
begin
  for c, e in
    select k.key, k.value from jsonb_each_text(v_extra) k
    where exists (select 1 from information_schema.columns ic where ic.table_schema = 'auth' and ic.table_name = 'users' and ic.column_name = k.key)
  loop
    v_cols := v_cols || c;
    v_vals := v_vals || e;
  end loop;
  execute format('insert into auth.users (%s) values (%s)', (select string_agg(quote_ident(x), ', ') from unnest(v_cols) x), array_to_string(v_vals, ', '));
  return v_id;
end $$;
revoke all on function public.create_managed_learner(text, text) from public, anon, authenticated;

-- ------------------------------------------------------------------ 3. add one family member
-- p_relation is how this person is related to the person who owns the email address. Returns {user_id, name, relation, enrolled}.
-- Everything happens in one step: if the course is not open to them or the batch is full, nobody is created.
create or replace function public.add_family_learner(
  p_academy uuid, p_email text, p_name text, p_phone text, p_gender text, p_relation text, p_course uuid default null, p_batch uuid default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_name text := nullif(regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'), '');
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_gender text := nullif(lower(trim(coalesce(p_gender, ''))), '');
  v_rel text := lower(trim(coalesce(p_relation, '')));
  v_uid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'students')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if not (exists (select 1 from public.academies a where a.id = p_academy and a.status = 'active' and a.deleted_at is null) and public.academy_is_live(p_academy)) then
    raise exception 'This academy is not taking new students right now' using errcode = '55000';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then raise exception 'The email address is not valid' using errcode = '22023'; end if;
  if v_name is null or char_length(v_name) not between 2 and 120 then raise exception 'The name must be 2 to 120 characters' using errcode = '22023'; end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'The phone number is not valid' using errcode = '22023'; end if;
  if v_gender is not null and v_gender not in ('male', 'female') then raise exception 'The gender must be male or female' using errcode = '22023'; end if;
  if v_rel not in ('child', 'spouse', 'parent', 'sibling', 'other') then raise exception 'Choose how this person is related to the email address' using errcode = '22023'; end if;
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

  -- The same name under the same email, still a student here: almost certainly a second press of the button.
  if exists (
    select 1 from public.family_learners fl
    join public.memberships m on m.user_id = fl.learner_id and m.academy_id = fl.academy_id and m.role = 'student' and m.status <> 'removed'
    join public.profiles p on p.id = fl.learner_id
    where fl.academy_id = p_academy and fl.owner_email = v_email and lower(p.full_name) = lower(v_name)
  ) then
    raise exception '% is already added under this email address', v_name using errcode = '23505';
  end if;
  if (select count(*) from public.family_learners fl where fl.academy_id = p_academy and fl.owner_email = v_email) >= 12 then
    raise exception 'Up to 12 family members can share one email address' using errcode = '22023';
  end if;

  v_uid := public.create_managed_learner(v_name, 'learner-' || gen_random_uuid()::text || '@learners.invalid');
  insert into public.family_learners (learner_id, academy_id, owner_email, relation, created_by) values (v_uid, p_academy, v_email, v_rel, auth.uid());
  -- Same step as any student: the academy membership, the course and the batch (it refuses a full batch, which undoes all of this).
  perform public.apply_student_import(p_academy, v_uid, v_phone, p_course, p_batch, v_gender);

  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'student.family_added', 'academy', p_academy::text,
          jsonb_build_object('user_id', v_uid, 'relation', v_rel, 'course_id', p_course, 'batch_id', p_batch));
  return jsonb_build_object('user_id', v_uid, 'name', v_name, 'relation', v_rel, 'enrolled', p_course is not null);
end $$;
revoke execute on function public.add_family_learner(uuid, text, text, text, text, text, uuid, uuid) from public, anon;
grant execute on function public.add_family_learner(uuid, text, text, text, text, text, uuid, uuid) to authenticated;

-- ------------------------------------------------------------------ 4. who already uses this email address
-- For the Add a student form: the people of this academy on that email address (the account holder, family members, and anyone waiting
-- for the account holder to sign up). Names only; the staff who can add students can already see them on the Students list.
create or replace function public.students_sharing_email(p_academy uuid, p_email text)
returns table (learner_name text, learner_relation text, learner_state text)
language plpgsql stable security definer set search_path = '' as $$
declare v_email text := lower(trim(coalesce(p_email, '')));
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'students')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
    select p.full_name, 'self'::text, m.status::text
      from auth.users u
      join public.memberships m on m.user_id = u.id and m.academy_id = p_academy and m.role = 'student'
      left join public.profiles p on p.id = u.id
     where lower(u.email) = v_email
    union all
    select p.full_name, fl.relation, m.status::text
      from public.family_learners fl
      join public.memberships m on m.user_id = fl.learner_id and m.academy_id = fl.academy_id and m.role = 'student'
      left join public.profiles p on p.id = fl.learner_id
     where fl.academy_id = p_academy and fl.owner_email = v_email
    union all
    select sp.full_name, 'self'::text, 'waiting'::text
      from public.student_preregistrations sp
     where sp.academy_id = p_academy and sp.email = v_email and sp.status = 'pending'
    limit 20;
end $$;
revoke execute on function public.students_sharing_email(uuid, text) from public, anon;
grant execute on function public.students_sharing_email(uuid, text) to authenticated;

-- ------------------------------------------------------------------ 5. the Students list
-- One row per family member of this academy, so the list can show how they are related and which email they share. The list itself
-- (academy_students) is not changed, so the page keeps working whether or not this migration has been run.
create or replace function public.academy_family_learners(p_academy uuid)
returns table (learner_id uuid, owner_email text, relation text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'students')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query select fl.learner_id, fl.owner_email, fl.relation from public.family_learners fl where fl.academy_id = p_academy;
end $$;
revoke execute on function public.academy_family_learners(uuid) from public, anon;
grant execute on function public.academy_family_learners(uuid) to authenticated;

-- ------------------------------------------------------------------ 6. email for a family learner goes to the family
-- Migration 34's function with two changes: the address is the family's (never the placeholder), and the subject starts with the
-- learner's first name. Everyone else is treated exactly as before.
create or replace function public.notify_users(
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
    select p_academy, f.user_id, coalesce(fl.owner_email, au.email), p_kind,
           left(case when fl.learner_id is not null and nullif(trim(pr.full_name), '') is not null
                     then split_part(trim(pr.full_name), ' ', 1) || ': ' else '' end || p_title, 200),
           left(p_body, 600), coalesce(p_params, '{}'::jsonb), p_link
    from fresh f
    join auth.users au on au.id = f.user_id
    left join public.family_learners fl on fl.learner_id = f.user_id
    left join public.profiles pr on pr.id = f.user_id
    left join public.notification_prefs np on np.user_id = f.user_id
    where p_email and coalesce(fl.owner_email, au.email) is not null and coalesce(np.email_enabled, true)
    returning 1
  )
  select count(*) into v_count from fresh;
  return v_count;
end $$;
