-- Migration 73 for the Ilm Academy Platform: one teacher, one class at a time (clashes are refused, existing ones are listed).
-- Paste all of this into the Supabase SQL editor and run it. It is safe to run twice.

-- ===== 20270102000073_teacher_one_class_at_a_time.sql =====
-- Migration 73: one teacher, one class at a time.
-- Until now nothing stopped the same teacher being given two classes at the same hour (a one-to-one class and a group batch, say), so a
-- teacher's timetable could show two classes at 5:00 pm. From here the database itself refuses it, whichever screen the change comes from:
--   * adding or moving a single class (save_session),
--   * laying out a weekly timetable (schedule_sessions): all or nothing, with the clashes named,
--   * giving a batch to a different teacher (save_batch): refused if the new teacher is busy at any of the batch's coming classes,
--   * setting up a one-to-one class (setup_one_to_one): it calls the timetable function, so it is all or nothing too.
-- Two classes clash when they share a teacher and their times overlap. One class ending at 5:30 and the next starting at 5:30 do not.
-- Cancelled classes and archived batches are ignored, so cancelling a class frees the slot.
-- Clashes that already exist are left alone (nothing is deleted or moved); the new function academy_teacher_clashes lists them so the
-- office can fix them, and marking attendance on such a class keeps working.
-- Safe to run twice.

-- ---------------------------------------------------------------------------------------------- the rule, in one place
-- Returns a sentence describing the first class of this teacher that overlaps [p_start, p_end), or null when the teacher is free.
-- Times in the sentence are Pakistan time, the same clock the class forms use.
create or replace function public.teacher_clash_text(
  p_teacher uuid, p_start timestamptz, p_end timestamptz, p_skip_session uuid default null, p_skip_batch uuid default null
) returns text
language plpgsql stable security definer set search_path = '' as $$
declare r record; v_name text;
begin
  select s.starts_at, s.ends_at, b.name as batch_name into r
  from public.class_sessions s join public.academy_batches b on b.id = s.batch_id
  where b.teacher_id = p_teacher and b.status <> 'archived' and s.status <> 'cancelled'
    and s.id is distinct from p_skip_session and b.id is distinct from p_skip_batch
    and s.starts_at < p_end and s.ends_at > p_start
  order by s.starts_at limit 1;
  if not found then return null; end if;
  select coalesce(nullif(trim(p.full_name), ''), 'This teacher') into v_name from public.profiles p where p.id = p_teacher;
  return format('%s already has "%s" on %s from %s to %s. A teacher cannot take two classes at the same time. Choose another time or another teacher.',
    coalesce(v_name, 'This teacher'), r.batch_name,
    to_char(r.starts_at at time zone 'Asia/Karachi', 'FMDay FMDD FMMonth'),
    to_char(r.starts_at at time zone 'Asia/Karachi', 'FMHH12:MI am'), to_char(r.ends_at at time zone 'Asia/Karachi', 'FMHH12:MI am'));
end $$;
revoke all on function public.teacher_clash_text(uuid, timestamptz, timestamptz, uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------- a class goes on the timetable or moves
create or replace function public.class_sessions_one_teacher() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_teacher uuid; v_text text;
begin
  if new.status = 'cancelled' then return new; end if;
  -- Editing a note or link, or marking a class held, does not change where it sits: leave it alone (so a class that already clashes can still be marked).
  if tg_op = 'UPDATE' and new.batch_id = old.batch_id and new.starts_at = old.starts_at and new.ends_at = old.ends_at and old.status <> 'cancelled' then
    return new;
  end if;
  select b.teacher_id into v_teacher from public.academy_batches b where b.id = new.batch_id and b.status <> 'archived';
  if v_teacher is null then return new; end if;
  -- One save at a time per teacher, so two people giving the same teacher the same hour cannot both pass the check.
  perform pg_advisory_xact_lock(hashtextextended('teacher-time:' || v_teacher::text, 0));
  v_text := public.teacher_clash_text(v_teacher, new.starts_at, new.ends_at, new.id);
  if v_text is not null then raise exception '%', v_text using errcode = '23P01'; end if;
  return new;
end $$;
revoke all on function public.class_sessions_one_teacher() from public, anon, authenticated;
drop trigger if exists class_sessions_one_teacher on public.class_sessions;
create trigger class_sessions_one_teacher before insert or update on public.class_sessions
  for each row execute function public.class_sessions_one_teacher();

-- ---------------------------------------------------------------------------------------------- a batch is given to another teacher
create or replace function public.academy_batches_one_teacher() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s record; v_first text; v_n integer := 0; v_text text;
begin
  if tg_op = 'INSERT' then return new; end if;   -- a new batch has no classes yet
  if new.teacher_id is null or new.status = 'archived' then return new; end if;
  -- Only a new teacher, or a batch coming back from the archive, can create a clash.
  if new.teacher_id is not distinct from old.teacher_id and old.status <> 'archived' then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('teacher-time:' || new.teacher_id::text, 0));
  for s in
    select starts_at, ends_at from public.class_sessions where batch_id = new.id and status = 'scheduled' and ends_at > now() order by starts_at
  loop
    v_text := public.teacher_clash_text(new.teacher_id, s.starts_at, s.ends_at, null, new.id);
    if v_text is not null then v_n := v_n + 1; v_first := coalesce(v_first, v_text); end if;
  end loop;
  if v_n > 0 then
    raise exception '%', 'This batch cannot be given to that teacher. ' || v_first
      || case when v_n > 1 then format(' (%s more coming classes of this batch clash as well.)', v_n - 1) else '' end
      using errcode = '23P01';
  end if;
  return new;
end $$;
revoke all on function public.academy_batches_one_teacher() from public, anon, authenticated;
drop trigger if exists academy_batches_one_teacher on public.academy_batches;
create trigger academy_batches_one_teacher before update on public.academy_batches
  for each row execute function public.academy_batches_one_teacher();

-- ---------------------------------------------------------------------------------------------- weekly timetable: all or nothing
-- Same as migration 68, plus: a class already on this batch's timetable is skipped (so running the same timetable twice still adds nothing
-- and never counts as a clash with itself), and if any new class would put the teacher in two places the whole timetable is refused, naming
-- the first clash and how many more there are.
create or replace function public.schedule_sessions(
  p_batch uuid, p_title text, p_weekdays integer[], p_start_time time, p_minutes integer default 60, p_from date default current_date,
  p_weeks integer default 12, p_timezone text default 'Asia/Karachi', p_join_url text default null
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  b public.academy_batches%rowtype; v_title text := nullif(trim(coalesce(p_title, '')), ''); v_url text := nullif(trim(coalesce(p_join_url, '')), '');
  v_days integer[]; v_n integer; v_start timestamptz; v_day date; v_end_day date := p_from + (coalesce(p_weeks, 0) * 7);
  v_total integer := 0; v_own text; v_clashes integer := 0; v_first text;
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
      if not exists (select 1 from public.class_sessions where batch_id = p_batch and starts_at = v_start) then
        begin
          insert into public.class_sessions (academy_id, batch_id, title, starts_at, ends_at, join_url, created_by)
          values (b.academy_id, p_batch, v_title, v_start, v_start + make_interval(mins => p_minutes), v_own, auth.uid())
          on conflict (batch_id, starts_at) do nothing;
          get diagnostics v_n = row_count;
          v_total := v_total + v_n;
        exception when exclusion_violation then
          v_clashes := v_clashes + 1;
          v_first := coalesce(v_first, sqlerrm);
        end;
      end if;
    end if;
    v_day := v_day + 1;
  end loop;
  -- Raising here undoes every class this call added, so a timetable is never half there.
  if v_clashes > 0 then
    raise exception '%', v_first || case when v_clashes > 1 then format(' (%s more classes in this timetable clash as well. Nothing was added.)', v_clashes - 1) else ' Nothing was added.' end
      using errcode = '23P01';
  end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), b.academy_id, 'sessions.scheduled', 'batch', p_batch::text, jsonb_build_object('created', v_total, 'weeks', p_weeks));
  return v_total;
end $$;

-- ---------------------------------------------------------------------------------------------- clashes that already exist
-- One row per pair of batches whose classes overlap for the same teacher, counting only classes still to come and not cancelled.
create or replace function public.academy_teacher_clashes(p_academy uuid)
returns table (teacher_id uuid, teacher_name text, batch_a uuid, batch_a_name text, batch_b uuid, batch_b_name text, clashes integer, first_at timestamptz, first_end timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  with mine as (
    select s.id, s.batch_id, s.starts_at, s.ends_at, b.teacher_id as tid, b.name as bname
    from public.class_sessions s join public.academy_batches b on b.id = s.batch_id
    where b.academy_id = p_academy and b.teacher_id is not null and b.status <> 'archived' and s.status = 'scheduled' and s.ends_at > now()
  )
  select a.tid, coalesce(nullif(trim(p.full_name), ''), 'Teacher')::text, a.batch_id, a.bname::text, o.batch_id, o.bname::text,
         count(*)::integer, min(greatest(a.starts_at, o.starts_at)), min(least(a.ends_at, o.ends_at))
  from mine a
  join mine o on o.tid = a.tid and (a.batch_id < o.batch_id or (a.batch_id = o.batch_id and a.id < o.id))
             and a.starts_at < o.ends_at and a.ends_at > o.starts_at
  left join public.profiles p on p.id = a.tid
  group by a.tid, p.full_name, a.batch_id, a.bname, o.batch_id, o.bname
  order by min(greatest(a.starts_at, o.starts_at)), a.bname
  limit 50;
end $$;
revoke execute on function public.academy_teacher_clashes(uuid) from public, anon;
grant execute on function public.academy_teacher_clashes(uuid) to authenticated;
