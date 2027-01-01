-- Migration 68: join a class through the platform.
--
-- Until now the "Join class" button opened the meeting link straight from the page, and the reminder email carried the raw link too. A link
-- pasted into a class when it was created was also a COPY of the batch link, so changing the batch link later left every existing class on
-- the old address. This migration fixes both and adds the small pieces the new /join/<class> page needs:
--   * class_join(): checks the person may join (a student of the batch, its teacher, or someone who runs classes), says whether the class is
--     open yet, returns the link only when it is, and records that a student clicked in;
--   * class_joins: who clicked in, so the teacher's attendance sheet can show "Joined" as a hint (it never marks attendance by itself);
--   * save_session / schedule_sessions stop copying the batch link. A class keeps its own link only when it is a different one, so the
--     batch link is read fresh every time (existing copies that equal the batch link are cleared below);
--   * queue_class_reminders puts the class id in the email instead of the raw link, so the email button goes through the same page.
-- Safe to run twice. Nothing here changes who can see which rows: clients still read through the same policies.

-- ----------------------------------------------------------------------------------------------------------- who clicked in
create table if not exists public.class_joins (
  session_id uuid not null references public.class_sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  batch_id uuid not null references public.academy_batches (id) on delete cascade,
  academy_id uuid not null references public.academies (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (session_id, user_id)
);
create index if not exists class_joins_batch_idx on public.class_joins (batch_id);

alter table public.class_joins enable row level security;
drop policy if exists class_joins_read on public.class_joins;
create policy class_joins_read on public.class_joins for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin() or public.can_run_batch(batch_id));
revoke all on public.class_joins from anon, authenticated;
grant select on public.class_joins to authenticated;

-- ----------------------------------------------------------------------------------------------------------- the join check
-- One call does everything the join page needs. state is one of:
--   open       the link is returned (students: from p_minutes_before minutes before the start until the class ends; teachers and
--              people who run classes: any time, they are never locked out);
--   early      a student came before the window opened (no link is returned);
--   ended      a student came after the class ended;
--   cancelled  the class was cancelled;
--   no_link    nobody has added a meeting link to this class or its batch yet;
--   not_found  no such class, or it is not one of this person's classes (the two look the same on purpose).
create or replace function public.class_join(p_session uuid, p_minutes_before integer default 10) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s public.class_sessions%rowtype; b public.academy_batches%rowtype;
  v_host boolean; v_link text; v_state text; v_before integer := greatest(0, least(coalesce(p_minutes_before, 10), 60));
begin
  if auth.uid() is null then raise exception 'Sign in to continue' using errcode = '28000'; end if;
  select * into s from public.class_sessions where id = p_session;
  if not found then return jsonb_build_object('state', 'not_found'); end if;
  select * into b from public.academy_batches where id = s.batch_id;
  v_host := public.is_super_admin() or public.can_run_batch(s.batch_id);
  if not v_host and not public.can_see_batch(s.batch_id) then return jsonb_build_object('state', 'not_found'); end if;

  v_link := coalesce(s.join_url, b.join_url);
  if s.status = 'cancelled' then v_state := 'cancelled';
  elsif not v_host and now() > s.ends_at then v_state := 'ended';
  elsif not v_host and now() < s.starts_at - make_interval(mins => v_before) then v_state := 'early';
  elsif v_link is null then v_state := 'no_link';
  else v_state := 'open';
  end if;

  if v_state = 'open' and not v_host then
    insert into public.class_joins (session_id, user_id, batch_id, academy_id) values (s.id, auth.uid(), s.batch_id, s.academy_id)
    on conflict (session_id, user_id) do nothing;
  end if;

  return jsonb_build_object(
    'state', v_state, 'link', case when v_state = 'open' then v_link end, 'host', v_host,
    'title', s.title, 'batch', b.name, 'starts_at', s.starts_at, 'ends_at', s.ends_at);
end $$;
revoke all on function public.class_join(uuid, integer) from public, anon;
grant execute on function public.class_join(uuid, integer) to authenticated;

-- ----------------------------------------------------------------------------------- classes read the batch link, never copy it
-- A class stores a link only when it is different from its batch's link. Same checks and messages as before.
create or replace function public.save_session(
  p_batch uuid, p_id uuid default null, p_title text default null, p_starts_at timestamptz default null, p_minutes integer default 60,
  p_join_url text default null, p_note text default null, p_status text default 'scheduled'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  b public.academy_batches%rowtype; v_id uuid := p_id; v_title text := nullif(trim(coalesce(p_title, '')), ''); v_url text := nullif(trim(coalesce(p_join_url, '')), '');
  v_note text := nullif(trim(coalesce(p_note, '')), ''); v_own text;
begin
  select * into b from public.academy_batches where id = p_batch;
  if not found or not public.can_run_batch(p_batch) then raise exception 'Batch not found' using errcode = 'P0002'; end if;
  if b.status = 'archived' then raise exception 'This batch is archived' using errcode = '55000'; end if;
  if p_starts_at is null then raise exception 'Choose the date and time of the class' using errcode = '22023'; end if;
  if p_minutes is null or p_minutes not between 10 and 480 then raise exception 'A class lasts 10 minutes to 8 hours' using errcode = '22023'; end if;
  if v_title is null or char_length(v_title) not between 2 and 140 then raise exception 'Give the class a title of 2 to 140 characters' using errcode = '22023'; end if;
  if v_url is not null and not public.is_https_link(v_url) then raise exception 'The class link must start with https://' using errcode = '22023'; end if;
  if v_note is not null and char_length(v_note) > 500 then raise exception 'Keep the note under 500 characters' using errcode = '22023'; end if;
  if p_status not in ('scheduled', 'held', 'cancelled') then raise exception 'Choose scheduled, held or cancelled' using errcode = '22023'; end if;
  if v_id is not null and not exists (select 1 from public.class_sessions where id = v_id and batch_id = p_batch) then raise exception 'Class not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.class_sessions where batch_id = p_batch and starts_at = p_starts_at and id is distinct from v_id) then
    raise exception 'This batch already has a class at that time' using errcode = '23505';
  end if;
  v_own := case when v_url is not distinct from b.join_url then null else v_url end;
  if v_id is null then
    insert into public.class_sessions (academy_id, batch_id, title, starts_at, ends_at, join_url, note, status, created_by)
    values (b.academy_id, p_batch, v_title, p_starts_at, p_starts_at + make_interval(mins => p_minutes), v_own, v_note, p_status, auth.uid())
    returning id into v_id;
  else
    update public.class_sessions set title = v_title, starts_at = p_starts_at, ends_at = p_starts_at + make_interval(mins => p_minutes),
      join_url = v_own, note = v_note, status = p_status where id = v_id;
  end if;
  return v_id;
end $$;

create or replace function public.schedule_sessions(
  p_batch uuid, p_title text, p_weekdays integer[], p_start_time time, p_minutes integer default 60, p_from date default current_date,
  p_weeks integer default 12, p_timezone text default 'Asia/Karachi', p_join_url text default null
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  b public.academy_batches%rowtype; v_title text := nullif(trim(coalesce(p_title, '')), ''); v_url text := nullif(trim(coalesce(p_join_url, '')), '');
  v_days integer[]; v_n integer; v_start timestamptz; v_day date; v_end_day date := p_from + (coalesce(p_weeks, 0) * 7);
  v_total integer := 0; v_own text;
begin
  select * into b from public.academy_batches where id = p_batch;
  if not found or not public.can_run_batch(p_batch) then raise exception 'Batch not found' using errcode = 'P0002'; end if;
  if b.status = 'archived' then raise exception 'This batch is archived' using errcode = '55000'; end if;
  if v_title is null or char_length(v_title) not between 2 and 140 then raise exception 'Give the classes a title of 2 to 140 characters' using errcode = '22023'; end if;
  select coalesce(array_agg(distinct x order by x), '{}') into v_days from unnest(coalesce(p_weekdays, '{}')) x where x between 1 and 7;
  if cardinality(v_days) = 0 then raise exception 'Choose at least one day of the week' using errcode = '22023'; end if;
  if p_start_time is null then raise exception 'Choose the time the class starts' using errcode = '22023'; end if;
  if p_minutes is null or p_minutes not between 10 and 480 then raise exception 'A class lasts 10 minutes to 8 hours' using errcode = '22023'; end if;
  if p_from is null or p_from < current_date - 60 then raise exception 'Start the timetable no earlier than 60 days ago' using errcode = '22023'; end if;
  if p_weeks is null or p_weeks not between 1 and 52 then raise exception 'Choose 1 to 52 weeks' using errcode = '22023'; end if;
  if v_url is not null and not public.is_https_link(v_url) then raise exception 'The class link must start with https://' using errcode = '22023'; end if;
  begin perform now() at time zone p_timezone; exception when others then raise exception 'That time zone is not recognised' using errcode = '22023'; end;
  if cardinality(v_days) * p_weeks > 120 then raise exception 'That is more than 120 classes. Shorten the period.' using errcode = '22023'; end if;

  v_own := case when v_url is not distinct from b.join_url then null else v_url end;
  v_day := p_from;
  while v_day < v_end_day loop
    if extract(isodow from v_day)::integer = any (v_days) then
      v_start := (v_day::timestamp + p_start_time) at time zone p_timezone;
      insert into public.class_sessions (academy_id, batch_id, title, starts_at, ends_at, join_url, created_by)
      values (b.academy_id, p_batch, v_title, v_start, v_start + make_interval(mins => p_minutes), v_own, auth.uid())
      on conflict (batch_id, starts_at) do nothing;
      get diagnostics v_n = row_count;
      v_total := v_total + v_n;
    end if;
    v_day := v_day + 1;
  end loop;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), b.academy_id, 'sessions.scheduled', 'batch', p_batch::text, jsonb_build_object('created', v_total, 'weeks', p_weeks));
  return v_total;
end $$;

-- Existing classes that are a plain copy of their batch's link go back to reading it from the batch. A class whose link differs from the
-- batch's (an own link, or a copy made before the batch link changed) is left alone: the admin page marks those "Own link" so they can be
-- cleared or kept on purpose.
update public.class_sessions s set join_url = null
from public.academy_batches b
where b.id = s.batch_id and s.join_url is not null and s.join_url = b.join_url;

-- ------------------------------------------------------------------------------------------------- reminders point at the platform
-- The email carries the class id; the button goes through /join/<id>, which checks the person and reads the current link. Rows already
-- waiting in the queue keep their old raw link, and the mailer still understands those.
create or replace function public.queue_class_reminders(p_hours integer default 24) returns integer
language plpgsql security definer set search_path = '' as $$
declare s record; v_users uuid[]; v_total integer := 0; v_when text;
begin
  for s in
    select cs.id, cs.academy_id, cs.title, cs.starts_at, b.name as batch_name, b.teacher_id, b.id as batch_id
    from public.class_sessions cs join public.academy_batches b on b.id = cs.batch_id join public.academies a on a.id = cs.academy_id
    where cs.status = 'scheduled' and cs.reminder_sent_at is null and a.status = 'active'
      and cs.starts_at > now() and cs.starts_at <= now() + make_interval(hours => greatest(1, least(coalesce(p_hours, 24), 72)))
    order by cs.starts_at limit 500
  loop
    select coalesce(array_agg(bs.student_id), '{}') into v_users from public.batch_students bs where bs.batch_id = s.batch_id and bs.status = 'active';
    if s.teacher_id is not null then v_users := v_users || s.teacher_id; end if;
    v_when := to_char(s.starts_at at time zone 'Asia/Karachi', 'FMDy, FMDD Mon, FMHH12:MI AM');
    v_total := v_total + public.notify_users(s.academy_id, v_users, 'class_reminder', 'Class: ' || s.title || ' at ' || v_when, s.batch_name,
      jsonb_build_object('batch', s.batch_name, 'title', s.title, 'starts_at', s.starts_at, 'session_id', s.id), '/learn/classes',
      'class-reminder:' || s.id || ':' || extract(epoch from s.starts_at)::bigint, true);
    update public.class_sessions set reminder_sent_at = now() where id = s.id;
  end loop;
  return v_total;
end $$;
