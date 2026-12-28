-- Migration 23: free books can be read online without an account.
-- Before: every file needed a signed-in account, free books included.
-- Now: a visitor who is not signed in may VIEW a book whose access tier is 'free'. Everything else is unchanged:
--   * the legal gate still comes first (approved record with evidence, not expired, online view granted);
--   * download still needs a signed-in account;
--   * premium and academy books still need a signed-in account with the right entitlement or membership.
-- Replaces one function in place (CREATE OR REPLACE, same signature, grants kept) and adds one storage policy.
-- No DROP, no data deleted. Safe to run once, after migration 22.

create or replace function public.can_access_resource(p_resource uuid, p_purpose text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  r public.resources%rowtype;
  v_uid uuid := auth.uid();
  v_academy_active boolean := true;
begin
  select * into r from public.resources where id = p_resource and deleted_at is null;
  if not found then return false; end if;

  if p_purpose = 'review' then
    return v_uid is not null and (public.is_super_admin() or (r.academy_id is not null and public.is_academy_staff(r.academy_id)));
  end if;
  if p_purpose not in ('view', 'download') then return false; end if;

  if r.status <> 'published' then return false; end if;
  if r.academy_id is not null then
    select (a.status = 'active' and a.deleted_at is null) into v_academy_active from public.academies a where a.id = r.academy_id;
    if not coalesce(v_academy_active, false) then return false; end if;
  end if;

  -- Legal gate first: no tier or purchase can override it.
  if not public.resource_legally_allows(p_resource, p_purpose) then return false; end if;

  -- A free book may be viewed without an account. Nothing else is open to a visitor who is not signed in.
  if v_uid is null then return p_purpose = 'view' and r.access_tier = 'free'; end if;

  case r.access_tier
    when 'free' then return true;
    when 'premium' then
      return (r.academy_id is null and public.has_entitlement(v_uid, 'platform', null))
          or public.has_entitlement(v_uid, 'resource', r.id)
          or (r.academy_id is not null and public.has_entitlement(v_uid, 'academy', r.academy_id));
    when 'academy' then
      return r.academy_id is not null and (
        public.has_academy_role(r.academy_id, array['academy_owner','academy_admin','instructor','student']::public.membership_role[])
        or public.has_entitlement(v_uid, 'academy', r.academy_id));
  end case;
  return false;
end $$;

-- The signed URL for reading is created with the visitor's own client, so storage must let the anonymous role read the
-- object. It asks the same function, which for a visitor who is not signed in says yes only for viewing a free book.
create policy resources_private_read_free on storage.objects for select to anon
  using (bucket_id = 'resources-private' and public.can_access_resource(((storage.foldername(name))[1])::uuid, 'view'));
