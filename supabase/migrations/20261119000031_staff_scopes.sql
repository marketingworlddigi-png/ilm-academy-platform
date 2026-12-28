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
