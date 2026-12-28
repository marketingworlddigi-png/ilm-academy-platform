-- Migration 30: the "approved distribution permission" is no longer required.
-- Before: a book could only be published, listed, read or downloaded while it had an APPROVED, unexpired record in
-- copyright_permissions (evidence, verifier, grant flags). Every one of the 24 imported books was stuck as a draft.
-- Now: publishing a book is the only switch. A published book is listed, readable and (subject to its access tier)
-- downloadable. The access tier rules (free / premium / academy) in can_access_resource are unchanged.
--
-- What this changes (nothing is dropped except the five gate pieces named below; no row is touched):
--   1. resources_publish_guard_trg / resources_publish_guard()  dropped  (blocked status -> published without approval)
--   2. resources_insert_guard()      reworded, same rule: academy staff still create resources as drafts and publish as a
--                                    separate step (so a book is never listed before its file is uploaded)
--   3. resource_legally_allows()     view and download are legally open for any live resource (was: approved + grants)
--   4. resource_permission_valid()   dropped, and the resources_read policy no longer asks for it
--   5. public_resource_info()        keeps returning attribution and licence when a record exists; the two grants are true
-- The copyright_permissions table stays as an OPTIONAL record (owner, source, licence, attribution, evidence). The
-- existing guards on that table (only a platform admin edits an approved record) keep working on the rows that have one.
-- Safe to run once, after migration 29.

-- 1. Publishing no longer needs an approved permission.
drop trigger if exists resources_publish_guard_trg on public.resources;
drop function if exists public.resources_publish_guard();

-- 2. Same rule as before (new resources start as drafts for academy staff), without mentioning permission.
create or replace function public.resources_insert_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> 'draft' and auth.uid() is not null and not public.is_super_admin() then
    raise exception 'New resources must be created as drafts; upload the file, then publish'
      using errcode = '42501';
  end if;
  return new;
end $$;

-- 3. The legal gate becomes "the resource exists". The access tier is still decided by can_access_resource().
create or replace function public.resource_legally_allows(p_resource uuid, p_purpose text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_purpose in ('view', 'download')
    and exists (select 1 from public.resources r where r.id = p_resource and r.deleted_at is null);
$$;

-- 4. Public listing no longer depends on a permission record. The policy is rebuilt first because it used the function.
drop policy resources_read on public.resources;
create policy resources_read on public.resources for select to anon, authenticated
  using (
    deleted_at is null and (
      public.is_super_admin()
      or (academy_id is not null and public.is_academy_staff(academy_id))
      or (
        status = 'published'
        and (academy_id is null or exists (select 1 from public.academies a where a.id = academy_id and a.status = 'active'))
      )
    )
  );

-- 5. What a public book page may show. A left join, so a book with no record at all still returns its row.
create or replace function public.public_resource_info(p_resource uuid)
returns table (attribution_text text, license_type public.license_type, allow_online_view boolean, allow_download boolean)
language sql stable security definer set search_path = '' as $$
  select p.attribution_text, coalesce(p.license_type, 'unknown'::public.license_type), true, true
  from public.resources r
  left join public.copyright_permissions p on p.resource_id = r.id
  where r.id = p_resource
    and r.status = 'published' and r.deleted_at is null
    and (r.academy_id is null or exists (select 1 from public.academies a where a.id = r.academy_id and a.status = 'active'));
$$;

drop function if exists public.resource_permission_valid(uuid);
