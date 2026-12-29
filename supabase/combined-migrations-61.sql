-- Migration 61 for the Ilm Academy Platform: edit a student's details from the Students page. Run once in the Supabase SQL editor.
-- Run it only after migrations 1 to 60 are applied. It adds one function (update_student_details) that the new Edit student page calls to
-- correct a student's phone number and brother or sister mark, and, for a family student the academy added, their name, relation and the
-- family's email address. No table is changed and no existing row is touched until someone presses Save.
-- Safe to run twice.

-- ===== 20261230000061_edit_student_details.sql =====
-- Migration 61: edit a student's details from the Students page.
--
-- Until now the Students page could only change a student's status and (migration 54) their brother or sister mark. A wrong phone number,
-- a misspelt name or a family member listed under the wrong relation had no place to be fixed. This adds one function the Edit student
-- page calls. What it may change depends on whose record it is:
--
--   * every student        the phone or WhatsApp number and brother or sister, both kept per academy on the membership
--   * family learners      also the name, how they are related and the family's email address. The academy created these records
--     (migration 60), nobody signs in as them, so the academy is the one who keeps their details right.
--
-- A student who signed up with their own account keeps their own name and sign-in email: those belong to that person across every academy
-- they study with, so this function refuses to change them (the Edit page shows them read-only). Nothing is deleted. Safe to run twice.
--
-- Empty phone or gender clears them. A name, relation or family email that is not given is left as it is.

create or replace function public.update_student_details(
  p_academy uuid, p_user uuid, p_name text default null, p_phone text default null, p_gender text default null,
  p_relation text default null, p_family_email text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := nullif(regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'), '');
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_gender text := nullif(lower(trim(coalesce(p_gender, ''))), '');
  v_rel text := nullif(lower(trim(coalesce(p_relation, ''))), '');
  v_email text := nullif(lower(trim(coalesce(p_family_email, ''))), '');
  m public.memberships%rowtype;
  fl public.family_learners%rowtype;
  v_managed boolean;
  v_old_name text;
  v_new_name text;
  v_new_email text;
  v_changed text[] := '{}';
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'students')) then raise exception 'Not allowed' using errcode = '42501'; end if;

  select * into m from public.memberships where academy_id = p_academy and user_id = p_user and role = 'student' for update;
  if not found then raise exception 'Student not found' using errcode = 'P0002'; end if;

  if v_phone is not null and v_phone !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'The phone number is not valid' using errcode = '22023'; end if;
  if v_gender is not null and v_gender not in ('male', 'female') then raise exception 'Choose brother or sister' using errcode = '22023'; end if;

  select * into fl from public.family_learners where learner_id = p_user and academy_id = p_academy;
  v_managed := found;

  if v_managed then
    select p.full_name into v_old_name from public.profiles p where p.id = p_user;
    if v_name is not null and char_length(v_name) not between 2 and 120 then raise exception 'The name must be 2 to 120 characters' using errcode = '22023'; end if;
    if v_rel is not null and v_rel not in ('child', 'spouse', 'parent', 'sibling', 'other') then
      raise exception 'Choose how this person is related to the email address' using errcode = '22023';
    end if;
    if v_email is not null and (v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254) then
      raise exception 'The email address is not valid' using errcode = '22023';
    end if;

    v_new_name := coalesce(v_name, v_old_name);
    v_new_email := coalesce(v_email, fl.owner_email);

    if v_new_email is distinct from fl.owner_email then
      if (select count(*) from public.family_learners x where x.academy_id = p_academy and x.owner_email = v_new_email and x.learner_id <> p_user) >= 12 then
        raise exception 'Up to 12 family members can share one email address' using errcode = '22023';
      end if;
    end if;
    -- The same name under the same email, still a student here, would be two records of one person.
    if (v_new_name is distinct from v_old_name or v_new_email is distinct from fl.owner_email) and exists (
      select 1 from public.family_learners x
      join public.memberships xm on xm.user_id = x.learner_id and xm.academy_id = x.academy_id and xm.role = 'student' and xm.status <> 'removed'
      join public.profiles xp on xp.id = x.learner_id
      where x.academy_id = p_academy and x.owner_email = v_new_email and x.learner_id <> p_user and lower(xp.full_name) = lower(v_new_name)
    ) then
      raise exception '% is already added under this email address', v_new_name using errcode = '23505';
    end if;

    if v_name is not null and v_name is distinct from v_old_name then
      update public.profiles set full_name = v_name where id = p_user;
      v_changed := array_append(v_changed, 'name');
    end if;
    if v_rel is not null and v_rel is distinct from fl.relation then
      update public.family_learners set relation = v_rel where learner_id = p_user;
      v_changed := array_append(v_changed, 'relation');
    end if;
    if v_new_email is distinct from fl.owner_email then
      update public.family_learners set owner_email = v_new_email where learner_id = p_user;
      v_changed := array_append(v_changed, 'family_email');
    end if;
  elsif v_name is not null or v_rel is not null or v_email is not null then
    raise exception 'Only the student can change their own name and email address' using errcode = '42501';
  end if;

  if v_phone is distinct from m.phone then v_changed := array_append(v_changed, 'phone'); end if;
  if v_gender is distinct from m.gender then v_changed := array_append(v_changed, 'gender'); end if;
  update public.memberships set phone = v_phone, gender = v_gender where academy_id = p_academy and user_id = p_user and role = 'student';

  if cardinality(v_changed) > 0 then
    insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
    values (auth.uid(), p_academy, 'student.edited', 'academy', p_academy::text, jsonb_build_object('user_id', p_user, 'changed', to_jsonb(v_changed)));
  end if;
end $$;
revoke execute on function public.update_student_details(uuid, uuid, text, text, text, text, text) from public, anon;
grant execute on function public.update_student_details(uuid, uuid, text, text, text, text, text) to authenticated;
