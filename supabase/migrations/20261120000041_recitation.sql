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
