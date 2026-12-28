-- Migration 45: the class library. An academy keeps its own books, notes, worksheets, slides and audio for its students only, inside
-- a storage allowance set by its plan.
--
-- This is the academy's own material, not the platform's public library. The platform library (resources, migration 2) holds published
-- books with a copyright check by a platform administrator. Here the academy says it has the right to share the file with its own
-- students (the box it ticks is recorded with the time and who ticked it), and the file is never public: it opens only for
--   * the academy's owner, full administrators and helpers with the "classes" scope (all files, including hidden ones),
--   * the academy's teachers and its active students (files that are switched on), and, when a file is for one course, only the students
--     enrolled in that course (a teacher sees every file that is switched on),
--   * a platform administrator (to act on a copyright complaint).
-- A suspended or removed student sees nothing. Parents do not see the library.
--
-- Storage: the plan gets a storage allowance in megabytes (0 means the plan has no library). What counts is every file in the library
-- plus the students' recitation recordings (migration 41), so the allowance is honest about what the academy fills. Uploading stops
-- when the allowance is full or when the academy's subscription has lapsed; reading never stops. The allowances seeded below are
-- placeholders: a platform administrator sets them at Admin > Academy plans.
--
-- Where things live: the file is in the private "academy-library" bucket at <academy id>/<random>.<ext>. The table records what it
-- is. Clients only read; every change goes through a function.
-- Safe to run once, after migration 44.

-- ------------------------------------------------------------------------------------------------------------------ plan allowance
alter table public.academy_plans add column storage_mb integer not null default 1024 check (storage_mb between 0 and 10000000);
update public.academy_plans set storage_mb = 10240 where code = 'growth';
update public.academy_plans set storage_mb = 51200 where code = 'scale';

-- ------------------------------------------------------------------------------------------------------------------ the table
create table public.academy_files (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  course_id uuid references public.courses (id),   -- null = every student of the academy. No cascade: a course with files must be cleared first, so a file never becomes public to all by accident
  title text not null check (char_length(title) between 1 and 120),
  kind text not null default 'notes' check (kind in ('book', 'notes', 'worksheet', 'slides', 'audio', 'other')),
  description text check (description is null or char_length(description) <= 500),
  file_path text not null unique check (file_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|docx|pptx|png|jpg|webp|mp3|m4a|ogg)$'),
  mime_type text not null check (mime_type in ('application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'image/png', 'image/jpeg', 'image/webp',
    'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/ogg')),
  size_bytes bigint not null check (size_bytes between 1 and 52428800),
  is_visible boolean not null default true,        -- off = only the academy's staff see it
  rights_confirmed_at timestamptz not null,        -- the uploader said the academy may share this file with its students
  uploaded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index academy_files_academy_idx on public.academy_files (academy_id, created_at desc);
create index academy_files_course_idx on public.academy_files (course_id) where course_id is not null;
create trigger academy_files_touch before update on public.academy_files for each row execute function public.touch_updated_at();

alter table public.academy_files enable row level security;
create policy academy_files_staff_read on public.academy_files for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'classes'));
revoke all on public.academy_files from anon, authenticated;
grant select on public.academy_files to authenticated;

-- ------------------------------------------------------------------------------------------------------------------ helpers
-- Who may open one file. The students' side is decided here, in one place, for both the lists and the storage policy.
create function public.can_read_academy_file(p_file uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.academy_files f
    where f.id = p_file and (
      public.is_super_admin()
      or public.has_scope(f.academy_id, 'classes')
      or (f.is_visible and (
        public.has_academy_role(f.academy_id, array['instructor']::public.membership_role[])
        or (public.is_academy_student(f.academy_id) and (
          f.course_id is null
          or exists (select 1 from public.enrollments e where e.course_id = f.course_id and e.user_id = auth.uid() and e.status = 'active')))
      ))
    )
  );
$$;

-- The same question, asked by the file's storage path (the storage policy has the path, not the row).
create function public.academy_library_can_read(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.academy_files f where f.file_path = p_path and public.can_read_academy_file(f.id));
$$;

-- The plan's allowance in bytes. An academy without a subscription row counts as being on the starting plan.
create function public.academy_storage_limit_bytes(p_academy uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select p.storage_mb::bigint from public.academy_subscriptions s join public.academy_plans p on p.id = s.plan_id where s.academy_id = p_academy),
    (select p.storage_mb::bigint from public.academy_plans p where p.is_default),
    0) * 1048576;
$$;

-- Everything the academy keeps in storage: its library files and its students' recordings.
create function public.academy_storage_used_bytes(p_academy uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(size_bytes) from public.academy_files where academy_id = p_academy), 0)
       + coalesce((select sum(size_bytes) from public.recitations where academy_id = p_academy), 0);
$$;

-- May this person put a file into the academy's library right now: a class-library helper, an active academy, a subscription that has
-- not lapsed, and room left under the plan. The storage policy asks this before any upload begins.
create function public.academy_library_can_upload(p_academy uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_scope(p_academy, 'classes')
    and exists (select 1 from public.academies a where a.id = p_academy and a.status = 'active' and a.deleted_at is null)
    and public.academy_is_live(p_academy)
    and public.academy_storage_used_bytes(p_academy) < public.academy_storage_limit_bytes(p_academy);
$$;

revoke all on function public.can_read_academy_file(uuid), public.academy_library_can_read(text), public.academy_storage_limit_bytes(uuid),
  public.academy_storage_used_bytes(uuid), public.academy_library_can_upload(uuid) from public, anon;
grant execute on function public.can_read_academy_file(uuid), public.academy_library_can_read(text), public.academy_library_can_upload(uuid) to authenticated;

-- ------------------------------------------------------------------------------------------------------------------ storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('academy-library', 'academy-library', false, 52428800, array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'image/png', 'image/jpeg', 'image/webp',
    'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/ogg'])
on conflict (id) do nothing;

create policy academy_library_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'academy-library' and public.academy_library_can_upload(((storage.foldername(name))[1])::uuid));
create policy academy_library_read on storage.objects for select to authenticated
  using (bucket_id = 'academy-library' and (public.academy_library_can_read(name)
    or public.is_super_admin() or public.has_scope(((storage.foldername(name))[1])::uuid, 'classes')));
create policy academy_library_delete on storage.objects for delete to authenticated
  using (bucket_id = 'academy-library' and (public.is_super_admin() or public.has_scope(((storage.foldername(name))[1])::uuid, 'classes')));

-- ------------------------------------------------------------------------------------------------------------------ staff writes
-- The browser has already put the file in storage; this records it. The size is taken from storage when storage reports one, so a
-- browser cannot claim a small size for a big file.
create function public.add_academy_file(p_academy uuid, p_title text, p_kind text, p_description text, p_course uuid, p_path text, p_mime text,
  p_size bigint, p_rights boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_title text := trim(coalesce(p_title, ''));
  v_desc text := nullif(trim(coalesce(p_description, '')), '');
  v_ext text; v_expect text; v_size bigint; v_stored bigint; v_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.has_scope(p_academy, 'classes') then raise exception 'You cannot add files to this academy''s library' using errcode = '42501'; end if;
  if v_title = '' or char_length(v_title) > 120 then raise exception 'Give the file a title of up to 120 characters' using errcode = '22023'; end if;
  if p_kind is null or p_kind not in ('book', 'notes', 'worksheet', 'slides', 'audio', 'other') then raise exception 'Choose what kind of file this is' using errcode = '22023'; end if;
  if v_desc is not null and char_length(v_desc) > 500 then raise exception 'Keep the description under 500 characters' using errcode = '22023'; end if;
  if p_rights is not true then raise exception 'Confirm that your academy may share this file with its students' using errcode = '22023'; end if;
  if p_course is not null and not exists (select 1 from public.courses where id = p_course and academy_id = p_academy and deleted_at is null) then
    raise exception 'That course does not belong to this academy' using errcode = '22023';
  end if;

  v_ext := lower(substring(coalesce(p_path, '') from '\.([a-z0-9]+)$'));
  if p_path is null or left(p_path, char_length(p_academy::text) + 1) <> p_academy::text || '/' or p_path like '%..%' or array_length(string_to_array(p_path, '/'), 1) <> 2
     or v_ext is null or not exists (select 1 from storage.objects where bucket_id = 'academy-library' and name = p_path) then
    raise exception 'Upload the file first' using errcode = '22023';
  end if;
  v_expect := case p_mime
    when 'application/pdf' then 'pdf'
    when 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' then 'docx'
    when 'application/vnd.openxmlformats-officedocument.presentationml.presentation' then 'pptx'
    when 'image/png' then 'png' when 'image/jpeg' then 'jpg' when 'image/webp' then 'webp'
    when 'audio/mpeg' then 'mp3' when 'audio/mp4' then 'm4a' when 'audio/x-m4a' then 'm4a' when 'audio/ogg' then 'ogg'
  end;
  if v_expect is null or v_expect <> v_ext then
    raise exception 'This kind of file is not accepted. Use PDF, Word, PowerPoint, an image or audio.' using errcode = '22023';
  end if;

  -- Storage reports the real size on Supabase. Where it does not, the browser's number is used.
  select nullif(to_jsonb(o) -> 'metadata' ->> 'size', '')::bigint into v_stored from storage.objects o where o.bucket_id = 'academy-library' and o.name = p_path;
  v_size := coalesce(v_stored, p_size);
  if v_size is null or v_size < 1 or v_size > 52428800 then raise exception 'A file can be up to 50 MB' using errcode = '22023'; end if;

  -- One upload at a time per academy, so two files cannot both squeeze under the allowance.
  perform 1 from public.academies where id = p_academy for update;
  if not public.academy_is_live(p_academy) then raise exception 'Your subscription has lapsed. Renew it to add more files.' using errcode = '55000'; end if;
  if public.academy_storage_used_bytes(p_academy) + v_size > public.academy_storage_limit_bytes(p_academy) then
    raise exception 'Your plan''s storage is full. Delete files you no longer need, or ask us for a bigger plan.' using errcode = '53400';
  end if;
  if (select count(*) from public.academy_files where academy_id = p_academy) >= 2000 then
    raise exception 'The library holds up to 2,000 files. Delete some you no longer need.' using errcode = '53400';
  end if;

  insert into public.academy_files (academy_id, course_id, title, kind, description, file_path, mime_type, size_bytes, rights_confirmed_at, uploaded_by)
  values (p_academy, p_course, v_title, p_kind, v_desc, p_path, p_mime, v_size, now(), auth.uid()) returning id into v_id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'library.added', 'academy_file', v_id::text, jsonb_build_object('title', v_title, 'kind', p_kind, 'bytes', v_size));
  return v_id;
end $$;

create function public.update_academy_file(p_id uuid, p_title text, p_kind text, p_description text, p_course uuid, p_visible boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.academy_files%rowtype; v_title text := trim(coalesce(p_title, '')); v_desc text := nullif(trim(coalesce(p_description, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into f from public.academy_files where id = p_id for update;
  if not found or not (public.is_super_admin() or public.has_scope(f.academy_id, 'classes')) then raise exception 'That file was not found' using errcode = 'P0002'; end if;
  if v_title = '' or char_length(v_title) > 120 then raise exception 'Give the file a title of up to 120 characters' using errcode = '22023'; end if;
  if p_kind is null or p_kind not in ('book', 'notes', 'worksheet', 'slides', 'audio', 'other') then raise exception 'Choose what kind of file this is' using errcode = '22023'; end if;
  if v_desc is not null and char_length(v_desc) > 500 then raise exception 'Keep the description under 500 characters' using errcode = '22023'; end if;
  if p_course is not null and not exists (select 1 from public.courses where id = p_course and academy_id = f.academy_id and deleted_at is null) then
    raise exception 'That course does not belong to this academy' using errcode = '22023';
  end if;
  update public.academy_files set title = v_title, kind = p_kind, description = v_desc, course_id = p_course, is_visible = coalesce(p_visible, f.is_visible) where id = p_id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), f.academy_id, 'library.updated', 'academy_file', p_id::text, jsonb_build_object('title', v_title, 'visible', coalesce(p_visible, f.is_visible)));
end $$;

-- Remove a file. Returns where the file was so the app can delete it from storage too (the storage policy lets library staff do that).
create function public.delete_academy_file(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare f public.academy_files%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into f from public.academy_files where id = p_id for update;
  if not found or not (public.is_super_admin() or public.has_scope(f.academy_id, 'classes')) then raise exception 'That file was not found' using errcode = 'P0002'; end if;
  delete from public.academy_files where id = p_id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), f.academy_id, 'library.deleted', 'academy_file', p_id::text, jsonb_build_object('title', f.title, 'bytes', f.size_bytes));
  return f.file_path;
end $$;

-- ------------------------------------------------------------------------------------------------------------------ reads
-- Staff: every file, newest first, with who added it and which course it is for.
create function public.academy_library(p_academy uuid)
returns table (id uuid, title text, kind text, description text, course_id uuid, course_title text, file_path text, mime_type text, size_bytes bigint,
               is_visible boolean, uploaded_by_name text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select f.id, f.title, f.kind, f.description, f.course_id, c.title, f.file_path, f.mime_type, f.size_bytes, f.is_visible,
         coalesce(nullif(p.full_name, ''), 'Staff'), f.created_at
  from public.academy_files f
  left join public.courses c on c.id = f.course_id
  left join public.profiles p on p.id = f.uploaded_by
  where f.academy_id = p_academy
  order by f.created_at desc
  limit 2000;
end $$;

-- A student's (or teacher's) view: the files switched on that they may open, newest first.
create function public.my_library(p_academy uuid, p_limit integer default 300)
returns table (id uuid, title text, kind text, description text, course_id uuid, course_title text, file_path text, mime_type text, size_bytes bigint, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return query
  select f.id, f.title, f.kind, f.description, f.course_id, c.title, f.file_path, f.mime_type, f.size_bytes, f.created_at
  from public.academy_files f
  left join public.courses c on c.id = f.course_id
  where f.academy_id = p_academy and f.is_visible and public.can_read_academy_file(f.id)
  order by f.created_at desc
  limit least(greatest(coalesce(p_limit, 300), 1), 500);
end $$;

-- How full the academy's storage is, for the library page and the billing page.
create function public.academy_storage(p_academy uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'limit_bytes', public.academy_storage_limit_bytes(p_academy),
    'library_bytes', coalesce((select sum(size_bytes) from public.academy_files where academy_id = p_academy), 0),
    'recitation_bytes', coalesce((select sum(size_bytes) from public.recitations where academy_id = p_academy), 0),
    'files', (select count(*) from public.academy_files where academy_id = p_academy),
    'can_upload', public.academy_library_can_upload(p_academy));
end $$;

revoke execute on function
  public.add_academy_file(uuid, text, text, text, uuid, text, text, bigint, boolean), public.update_academy_file(uuid, text, text, text, uuid, boolean),
  public.delete_academy_file(uuid), public.academy_library(uuid), public.my_library(uuid, integer), public.academy_storage(uuid)
from public, anon;
grant execute on function
  public.add_academy_file(uuid, text, text, text, uuid, text, text, bigint, boolean), public.update_academy_file(uuid, text, text, text, uuid, boolean),
  public.delete_academy_file(uuid), public.academy_library(uuid), public.my_library(uuid, integer), public.academy_storage(uuid)
to authenticated;
