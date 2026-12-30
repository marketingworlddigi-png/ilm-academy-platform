-- Migration 63 for the Ilm Academy Platform: add someone to the team directly, from a form. Run once in the Supabase SQL editor.
-- Run it only after migrations 1 to 62 are applied. It adds one column (academy_invites.direct) and three functions
-- (add_team_member, claim_team_invites, and a helper the app cannot call). The new "Add them now" form on the Team page
-- calls them. Existing invitations and the invitation-link flow are not changed.
-- Safe to run once. If it stops with "already exists", it has already been applied.

-- ===== 20261231000063_team_direct_add.sql =====
-- Migration 63: add someone to the team directly, from a form.
-- Until now a teammate could only join by opening a single-use link. This adds a second way: the owner (or a full admin) types the
-- person's email and role. If that email already belongs to a confirmed account, the person joins the team at once. If not, a place is
-- held for 30 days and they join the first time they sign in with that exact, confirmed address (the same idea as the student waiting list).
-- A held place is stored as an academy_invites row with direct = true. Its token hash is the hash of a random value nobody ever sees,
-- so no link can ever redeem it: it can only be claimed by signing in with the confirmed email.
-- Additive only: one column and three functions. Existing invitations and the link flow are untouched.

alter table public.academy_invites add column if not exists direct boolean not null default false;

-- Shared by add_team_member and claim_team_invites. Not callable from the app.
create or replace function public.apply_team_membership(p_academy uuid, p_user uuid, p_role public.membership_role, p_scopes text[], p_title text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.memberships (academy_id, user_id, role, status, scopes, staff_title)
  values (p_academy, p_user, p_role, 'active', p_scopes, p_title)
  on conflict (academy_id, user_id, role) do update set status = 'active', scopes = excluded.scopes, staff_title = excluded.staff_title;
end $$;
revoke execute on function public.apply_team_membership(uuid, uuid, public.membership_role, text[], text) from public, anon, authenticated;

-- Same rules as invite_to_academy: who may add whom, what a teacher can carry, what a helper's permissions must look like.
-- Returns 'joined' (they are on the team now) or 'waiting' (a place is held until they sign in).
create or replace function public.add_team_member(
  p_academy uuid, p_email text, p_role public.membership_role, p_scopes text[] default null, p_title text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(trim(coalesce(p_email, ''))); v_title text := nullif(trim(coalesce(p_title, '')), ''); v_scopes text[];
  v_user uuid; v_confirmed boolean; v_active boolean; v_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if p_role not in ('instructor', 'academy_admin') then raise exception 'Add someone as a teacher or an admin' using errcode = '22023'; end if;

  if p_scopes is not null then
    select coalesce(array_agg(distinct x order by x), '{}') into v_scopes from unnest(p_scopes) x;
  end if;
  if p_role = 'instructor' and (v_scopes is not null or v_title is not null) then
    raise exception 'A teacher does not get helper permissions. Add them as an admin helper instead.' using errcode = '22023';
  end if;
  if v_scopes is not null and (cardinality(v_scopes) = 0 or not v_scopes <@ array['students', 'admissions', 'classes', 'fees', 'announcements']::text[]) then
    raise exception 'Choose what this person may do' using errcode = '22023';
  end if;
  if v_title is not null and char_length(v_title) not between 2 and 40 then raise exception 'Keep the job title between 2 and 40 characters' using errcode = '22023'; end if;

  if not (public.is_super_admin() or (public.is_academy_staff(p_academy)
          and (p_role = 'instructor' or v_scopes is not null or public.has_academy_role(p_academy, array['academy_owner']::public.membership_role[])))) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then raise exception 'Enter a valid email address' using errcode = '22023'; end if;

  select (status = 'active' and deleted_at is null) into v_active from public.academies where id = p_academy;
  if not coalesce(v_active, false) then raise exception 'This academy is not open yet' using errcode = '55000'; end if;

  select u.id, u.email_confirmed_at is not null into v_user, v_confirmed from auth.users u where lower(u.email) = v_email limit 1;

  if v_user is not null and coalesce(v_confirmed, false) then
    perform public.apply_team_membership(p_academy, v_user, p_role, v_scopes, v_title);
    update public.academy_invites set status = 'accepted', accepted_by = v_user, accepted_at = now()
      where academy_id = p_academy and email = v_email and role = p_role and status = 'pending';
    insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
    values (auth.uid(), p_academy, 'academy.team_added', 'academy', p_academy::text,
            jsonb_build_object('user_id', v_user, 'email', v_email, 'role', p_role, 'scopes', to_jsonb(v_scopes)));
    return 'joined';
  end if;

  update public.academy_invites set status = 'revoked'
    where academy_id = p_academy and email = v_email and role = p_role and status = 'pending';
  insert into public.academy_invites (academy_id, email, role, token_hash, invited_by, scopes, staff_title, direct, expires_at)
  values (p_academy, v_email, p_role,
          encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex'),
          auth.uid(), v_scopes, v_title, true, now() + interval '30 days') returning id into v_id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'academy.team_waiting', 'academy', p_academy::text,
          jsonb_build_object('invite_id', v_id, 'email', v_email, 'role', p_role, 'scopes', to_jsonb(v_scopes)));
  return 'waiting';
end $$;
revoke execute on function public.add_team_member(uuid, text, public.membership_role, text[], text) from public, anon;
grant execute on function public.add_team_member(uuid, text, public.membership_role, text[], text) to authenticated;

-- Called at sign-in. Matches held places by the signed-in person's confirmed email and applies them. A place that cannot be
-- applied now (teacher limit reached, academy closed) stays waiting for the owner to sort out.
create or replace function public.claim_team_invites() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_email text; v_ok boolean; i public.academy_invites%rowtype; v_n integer := 0;
begin
  if auth.uid() is null then return 0; end if;
  select lower(u.email), u.email_confirmed_at is not null into v_email, v_ok from auth.users u where u.id = auth.uid();
  if v_email is null or not coalesce(v_ok, false) then return 0; end if;
  for i in select * from public.academy_invites
           where email = v_email and direct and status = 'pending' and expires_at > now() order by created_at for update skip locked loop
    if exists (select 1 from public.academies a where a.id = i.academy_id and a.status = 'active' and a.deleted_at is null) then
      begin
        perform public.apply_team_membership(i.academy_id, auth.uid(), i.role, i.scopes, i.staff_title);
        update public.academy_invites set status = 'accepted', accepted_by = auth.uid(), accepted_at = now() where id = i.id;
        insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
        values (auth.uid(), i.academy_id, 'academy.team_joined', 'academy', i.academy_id::text,
                jsonb_build_object('invite_id', i.id, 'role', i.role, 'scopes', to_jsonb(i.scopes)));
        v_n := v_n + 1;
      exception when sqlstate '42501' or sqlstate '55000' or sqlstate '53400' or sqlstate '22023' or sqlstate 'P0002' then
        null;   -- teacher limit reached or similar: the place stays waiting
      end;
    end if;
  end loop;
  return v_n;
end $$;
revoke execute on function public.claim_team_invites() from public, anon;
grant execute on function public.claim_team_invites() to authenticated;
