-- Migration 48 for the Ilm Academy Platform: books and notes can be a web link (Google Drive and the like). Run once in the Supabase SQL editor (project: education-platform).
-- Run it only after migrations 1 to 47 are applied. Nothing existing is changed or deleted; every file already uploaded stays as it is.
-- The editor runs the whole paste as one request, so a failure should leave nothing half-applied. Until it is run, the app keeps working and simply does not offer links.

-- ===== 20261201000048_external_links.sql =====
-- Migration 48: books and notes can live somewhere else. A platform book, and a file in an academy's class library, may be a web link
-- (a Google Drive file, a Dropbox share, an Internet Archive page, any direct file link) instead of a file kept in Supabase Storage.
--
-- What a link is, and is not
--   * A link is a pointer. The file stays on the other site, under that site's own sharing settings. If a Google Drive file is shared with
--     "Anyone with the link", anyone who has the address can open it. This migration cannot lock or expire it. What the database
--     does decide is who is SHOWN the address: the platform library still asks can_access_resource (free / premium / academy), the class
--     library still asks can_read_academy_file (the academy's staff, its teachers, its active students).
--   * The address is never fetched by the server. It is only ever given back to a person's browser, as a link or a frame.
--
-- Part 1, platform library (resources)
--   * resources.has_external_file: a plain flag that the main file is a link. Public rows already show to everyone, so the flag is fine
--     there; the ADDRESS is not, so it lives in its own table (resource_links) that only platform administrators can read, and is handed
--     out by resource_link_for(), which asks can_access_resource first.
--   * A resource has an uploaded file OR a link, never both (a check). Setting a link hands back the old stored file's path so the app can
--     delete it; clearing a link takes a published book back to draft when nothing else is left to show.
--   * Only the functions below may change the flag (a guard), so an academy's staff, who may edit their own academy's resource rows,
--     cannot flip it by hand.
-- Part 2, class library (academy_files)
--   * file_path, mime_type and size_bytes may now be empty, and external_url is the other way to be a file: exactly one of the two
--     (a check). A link costs no storage, so it never uses the plan's allowance, but it still needs a live subscription and a plan that
--     has a class library, and it counts towards the 2,000-item limit.
--   * add_academy_link records one. update_academy_file and delete_academy_file already work on any row.
--   * academy_library() and my_library() return external_url as well (a function that returns a table cannot gain a column in place, so
--     both are dropped and created again, with the same grants).
-- Safe to run once, after migration 47. No data is deleted or changed: every existing row is an uploaded file and stays one.

-- ------------------------------------------------------------------------------------------------------------------ the address rule
-- One rule for every place an address is stored: https only, a public-looking host, no user name / password / port, no spaces, at most
-- 2,000 characters. (The app tidies a pasted link before it gets here; this is the backstop.)
create function public.is_external_link(p_url text) returns boolean
language sql immutable set search_path = '' as $$
  select p_url is not null
    and char_length(p_url) <= 2000
    and p_url ~ '^https://[^\s/?#@:]+/[^\s]*$'
    and substring(p_url from '^https://([^/]+)') ~ '^[^.]+(\.[^.]+)+$'
    and substring(p_url from '^https://([^/]+)') !~ '^[0-9.]+$'
    and lower(substring(p_url from '^https://([^/]+)')) !~ '\.(local|localhost|internal|lan|home|corp)$';
$$;
grant execute on function public.is_external_link(text) to anon, authenticated;

-- ------------------------------------------------------------------------------------------------------------------ part 1: platform
alter table public.resources add column has_external_file boolean not null default false;
alter table public.resources add constraint resources_one_main_source check (not (has_external_file and storage_path is not null));

create table public.resource_links (
  resource_id uuid primary key references public.resources (id) on delete cascade,
  url text not null check (public.is_external_link(url)),
  set_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger resource_links_touch before update on public.resource_links for each row execute function public.touch_updated_at();

alter table public.resource_links enable row level security;
create policy resource_links_admin_read on public.resource_links for select to authenticated using (public.is_super_admin());
revoke all on public.resource_links from anon, authenticated;
grant select on public.resource_links to authenticated;

-- Only the link functions may change the flag. They announce themselves with a setting that lasts for the one statement's transaction.
create function public.resources_link_flag_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if (tg_op = 'INSERT' and new.has_external_file)
     or (tg_op = 'UPDATE' and new.has_external_file is distinct from old.has_external_file) then
    if coalesce(current_setting('app.resource_link_write', true), '') <> '1' then
      raise exception 'A resource''s link is changed only by setting or clearing it' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger resources_link_flag_guard_trg before insert or update on public.resources for each row execute function public.resources_link_flag_guard();

-- Point a resource's main file at a web link. Returns the path of the file it replaces (null if there was none) so the app can remove that
-- file from storage. Platform administrators only.
create function public.set_resource_link(p_resource uuid, p_url text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_url text := trim(coalesce(p_url, '')); v_old text; r public.resources%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.is_super_admin() then raise exception 'Only a platform administrator can set a resource''s link' using errcode = '42501'; end if;
  select * into r from public.resources where id = p_resource and deleted_at is null for update;
  if not found then raise exception 'That resource was not found' using errcode = 'P0002'; end if;
  if not public.is_external_link(v_url) then
    raise exception 'That is not a usable link. Use a full https:// address of a public site, with no user name, port or spaces.' using errcode = '22023';
  end if;
  v_old := r.storage_path;
  perform set_config('app.resource_link_write', '1', true);
  update public.resources set storage_path = null, has_external_file = true where id = p_resource;
  insert into public.resource_links (resource_id, url, set_by) values (p_resource, v_url, auth.uid())
  on conflict (resource_id) do update set url = excluded.url, set_by = excluded.set_by;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), r.academy_id, 'resource.link_set', 'resource', p_resource::text,
          jsonb_build_object('host', substring(v_url from '^https://([^/]+)'), 'replaced_upload', v_old is not null));
  return v_old;
end $$;

-- Remove a resource's link. A published resource with no file left goes back to a draft, so the public never sees a book with nothing to
-- open; returns true when it did. To swap a link for an uploaded file in one step, pass the new file's path: the file is attached in the
-- same statement and the status is left alone (returns false). Platform administrators only.
create function public.clear_resource_link(p_resource uuid, p_new_path text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare r public.resources%rowtype; v_unpublished boolean := false; v_path text := nullif(trim(coalesce(p_new_path, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.is_super_admin() then raise exception 'Only a platform administrator can clear a resource''s link' using errcode = '42501'; end if;
  select * into r from public.resources where id = p_resource and deleted_at is null for update;
  if not found then raise exception 'That resource was not found' using errcode = 'P0002'; end if;
  if not r.has_external_file then return false; end if;
  perform set_config('app.resource_link_write', '1', true);
  delete from public.resource_links where resource_id = p_resource;
  if v_path is not null then
    update public.resources set has_external_file = false, storage_path = v_path where id = p_resource;
  else
    v_unpublished := r.status = 'published';
    update public.resources set has_external_file = false, status = case when status = 'published' then 'draft'::public.content_status else status end where id = p_resource;
  end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), r.academy_id, 'resource.link_cleared', 'resource', p_resource::text,
          jsonb_build_object('unpublished', v_unpublished, 'replaced_by_upload', v_path is not null));
  return v_unpublished;
end $$;

-- The address of a resource's link, for the person the access rules allow ('view', 'download', or 'review' for staff). Everyone else, and
-- a resource with no link, gets null.
create function public.resource_link_for(p_resource uuid, p_purpose text) returns text
language sql stable security definer set search_path = '' as $$
  select l.url from public.resource_links l
  where l.resource_id = p_resource and public.can_access_resource(p_resource, p_purpose);
$$;

revoke execute on function public.set_resource_link(uuid, text), public.clear_resource_link(uuid, text), public.resource_link_for(uuid, text) from public, anon;
grant execute on function public.set_resource_link(uuid, text), public.clear_resource_link(uuid, text) to authenticated;
grant execute on function public.resource_link_for(uuid, text) to anon, authenticated;

-- ------------------------------------------------------------------------------------------------------------------ part 2: class library
alter table public.academy_files alter column file_path drop not null;
alter table public.academy_files alter column mime_type drop not null;
alter table public.academy_files alter column size_bytes drop not null;
alter table public.academy_files add column external_url text check (external_url is null or public.is_external_link(external_url));
-- The older checks on the three columns still hold: a check passes when the value is empty, so they now apply to stored files only.
alter table public.academy_files add constraint academy_files_source_check check (
  (external_url is null and file_path is not null and mime_type is not null and size_bytes is not null)
  or (external_url is not null and file_path is null and mime_type is null and size_bytes is null));

-- Record a link in the academy's library. The academy says it may share what the link points at with its students (same box, same record
-- as an uploaded file). Needs a live subscription and a plan that has a class library, but no free storage, because nothing is stored.
create function public.add_academy_link(p_academy uuid, p_title text, p_kind text, p_description text, p_course uuid, p_url text, p_rights boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_title text := trim(coalesce(p_title, ''));
  v_desc text := nullif(trim(coalesce(p_description, '')), '');
  v_url text := trim(coalesce(p_url, ''));
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.has_scope(p_academy, 'classes') then raise exception 'You cannot add files to this academy''s library' using errcode = '42501'; end if;
  if v_title = '' or char_length(v_title) > 120 then raise exception 'Give the file a title of up to 120 characters' using errcode = '22023'; end if;
  if p_kind is null or p_kind not in ('book', 'notes', 'worksheet', 'slides', 'audio', 'other') then raise exception 'Choose what kind of file this is' using errcode = '22023'; end if;
  if v_desc is not null and char_length(v_desc) > 500 then raise exception 'Keep the description under 500 characters' using errcode = '22023'; end if;
  if p_rights is not true then raise exception 'Confirm that your academy may share this file with its students' using errcode = '22023'; end if;
  if not public.is_external_link(v_url) then
    raise exception 'That is not a usable link. Use a full https:// address of a public site, with no user name, port or spaces.' using errcode = '22023';
  end if;
  if p_course is not null and not exists (select 1 from public.courses where id = p_course and academy_id = p_academy and deleted_at is null) then
    raise exception 'That course does not belong to this academy' using errcode = '22023';
  end if;

  perform 1 from public.academies where id = p_academy for update;
  if not exists (select 1 from public.academies a where a.id = p_academy and a.status = 'active' and a.deleted_at is null) then
    raise exception 'This academy is not active' using errcode = '55000';
  end if;
  if not public.academy_is_live(p_academy) then raise exception 'Your subscription has lapsed. Renew it to add more files.' using errcode = '55000'; end if;
  if public.academy_storage_limit_bytes(p_academy) <= 0 then raise exception 'Your plan does not include a class library.' using errcode = '53400'; end if;
  if (select count(*) from public.academy_files where academy_id = p_academy) >= 2000 then
    raise exception 'The library holds up to 2,000 files. Delete some you no longer need.' using errcode = '53400';
  end if;

  insert into public.academy_files (academy_id, course_id, title, kind, description, external_url, rights_confirmed_at, uploaded_by)
  values (p_academy, p_course, v_title, p_kind, v_desc, v_url, now(), auth.uid()) returning id into v_id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'library.link_added', 'academy_file', v_id::text,
          jsonb_build_object('title', v_title, 'kind', p_kind, 'host', substring(v_url from '^https://([^/]+)')));
  return v_id;
end $$;

-- The same two read functions, now returning external_url. delete_academy_file already returns the stored path, which is null for a link.
drop function public.academy_library(uuid);
drop function public.my_library(uuid, integer);

create function public.academy_library(p_academy uuid)
returns table (id uuid, title text, kind text, description text, course_id uuid, course_title text, file_path text, mime_type text, size_bytes bigint,
               is_visible boolean, uploaded_by_name text, created_at timestamptz, external_url text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select f.id, f.title, f.kind, f.description, f.course_id, c.title, f.file_path, f.mime_type, f.size_bytes, f.is_visible,
         coalesce(nullif(p.full_name, ''), 'Staff'), f.created_at, f.external_url
  from public.academy_files f
  left join public.courses c on c.id = f.course_id
  left join public.profiles p on p.id = f.uploaded_by
  where f.academy_id = p_academy
  order by f.created_at desc
  limit 2000;
end $$;

create function public.my_library(p_academy uuid, p_limit integer default 300)
returns table (id uuid, title text, kind text, description text, course_id uuid, course_title text, file_path text, mime_type text, size_bytes bigint,
               created_at timestamptz, external_url text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return query
  select f.id, f.title, f.kind, f.description, f.course_id, c.title, f.file_path, f.mime_type, f.size_bytes, f.created_at, f.external_url
  from public.academy_files f
  left join public.courses c on c.id = f.course_id
  where f.academy_id = p_academy and f.is_visible and public.can_read_academy_file(f.id)
  order by f.created_at desc
  limit least(greatest(coalesce(p_limit, 300), 1), 500);
end $$;

-- The storage summary gains can_link: may this person add a link right now (it ignores how full the storage is).
create or replace function public.academy_storage(p_academy uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'limit_bytes', public.academy_storage_limit_bytes(p_academy),
    'library_bytes', coalesce((select sum(size_bytes) from public.academy_files where academy_id = p_academy), 0),
    'recitation_bytes', coalesce((select sum(size_bytes) from public.recitations where academy_id = p_academy), 0),
    'files', (select count(*) from public.academy_files where academy_id = p_academy),
    'can_upload', public.academy_library_can_upload(p_academy),
    'can_link', public.has_scope(p_academy, 'classes')
      and exists (select 1 from public.academies a where a.id = p_academy and a.status = 'active' and a.deleted_at is null)
      and public.academy_is_live(p_academy)
      and public.academy_storage_limit_bytes(p_academy) > 0);
end $$;

revoke execute on function public.add_academy_link(uuid, text, text, text, uuid, text, boolean), public.academy_library(uuid), public.my_library(uuid, integer) from public, anon;
grant execute on function public.add_academy_link(uuid, text, text, text, uuid, text, boolean), public.academy_library(uuid), public.my_library(uuid, integer) to authenticated;
