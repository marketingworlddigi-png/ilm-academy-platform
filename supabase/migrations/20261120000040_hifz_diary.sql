-- Migration 40: the Hifz diary. A Quran teacher records, for each student and each day, the three things a hifz class is built on:
--   sabaq  (the new lesson learnt today),
--   sabqi  (recent revision, the last few days of sabaq),
--   manzil (older revision, the part of the Quran already memorised).
-- Each entry says what was recited (free text, so "Surah Al-Baqarah 1 to 20" and "Para 3, pages 2 to 4" both work), how many lines, how well it
-- went, how many mistakes the teacher corrected, and an optional note. A student has at most one entry per kind per day; saving again the same
-- day replaces it.
--
-- Who reads what: staff with the "classes" scope write and read everything. A student reads only their own diary, through my_hifz(). A parent
-- linked through migration 39 reads their child's diary through parent_child_hifz(), under exactly the same checks as attendance and fees
-- (active link, plan includes the parent view, student still active). Nobody reads the table directly except the academy's staff.
--
-- Needs migration 39 (it reuses parent_link_access).

create table public.hifz_entries (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  entry_date date not null,
  kind text not null check (kind in ('sabaq', 'sabqi', 'manzil')),
  portion text not null check (char_length(portion) between 1 and 120),
  lines integer check (lines between 0 and 999),
  quality text not null default 'good' check (quality in ('excellent', 'good', 'fair', 'weak')),
  mistakes integer check (mistakes between 0 and 99),
  note text check (note is null or char_length(note) <= 300),
  entered_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (academy_id, student_id, entry_date, kind)
);
create index hifz_entries_student_idx on public.hifz_entries (academy_id, student_id, entry_date desc);
create trigger hifz_entries_touch before update on public.hifz_entries for each row execute function public.touch_updated_at();

alter table public.hifz_entries enable row level security;
create policy hifz_entries_staff_read on public.hifz_entries for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'classes'));
revoke all on public.hifz_entries from anon, authenticated;
grant select on public.hifz_entries to authenticated;

-- ---------------------------------------------------------------------------------------------------------------- writes (staff)
-- Save one entry, replacing the one for the same student, day and kind. Returns its id.
create function public.save_hifz_entry(
  p_academy uuid, p_student uuid, p_date date, p_kind text, p_portion text,
  p_lines integer default null, p_quality text default 'good', p_mistakes integer default null, p_note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_portion text := trim(coalesce(p_portion, ''));
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_today date := (now() at time zone 'Asia/Karachi')::date;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_kind is null or p_kind not in ('sabaq', 'sabqi', 'manzil') then raise exception 'Choose sabaq, sabqi or manzil' using errcode = '22023'; end if;
  if p_quality is null or p_quality not in ('excellent', 'good', 'fair', 'weak') then raise exception 'Choose how it went' using errcode = '22023'; end if;
  if v_portion = '' or char_length(v_portion) > 120 then raise exception 'Write what was recited, for example Surah Al-Baqarah 1 to 20 (up to 120 characters)' using errcode = '22023'; end if;
  if p_lines is not null and (p_lines < 0 or p_lines > 999) then raise exception 'Lines must be a number from 0 to 999' using errcode = '22023'; end if;
  if p_mistakes is not null and (p_mistakes < 0 or p_mistakes > 99) then raise exception 'Mistakes must be a number from 0 to 99' using errcode = '22023'; end if;
  if v_note is not null and char_length(v_note) > 300 then raise exception 'Keep the note under 300 characters' using errcode = '22023'; end if;
  if p_date is null or p_date > v_today or p_date < v_today - 365 then raise exception 'Choose a date from the past year, not a day in the future' using errcode = '22023'; end if;
  if not exists (select 1 from public.memberships m where m.academy_id = p_academy and m.user_id = p_student and m.role = 'student' and m.status = 'active') then
    raise exception 'That person is not an active student of this academy' using errcode = 'P0002';
  end if;

  insert into public.hifz_entries (academy_id, student_id, entry_date, kind, portion, lines, quality, mistakes, note, entered_by)
  values (p_academy, p_student, p_date, p_kind, v_portion, p_lines, p_quality, p_mistakes, v_note, auth.uid())
  on conflict (academy_id, student_id, entry_date, kind) do update
    set portion = excluded.portion, lines = excluded.lines, quality = excluded.quality, mistakes = excluded.mistakes, note = excluded.note, entered_by = excluded.entered_by
  returning id into v_id;
  return v_id;
end $$;

create function public.delete_hifz_entry(p_entry uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_academy uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select academy_id into v_academy from public.hifz_entries where id = p_entry;
  if not found then raise exception 'That entry was not found' using errcode = 'P0002'; end if;
  if not (public.is_super_admin() or public.has_scope(v_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  delete from public.hifz_entries where id = p_entry;
end $$;

-- ---------------------------------------------------------------------------------------------------------------- reads
-- Every active student with the last 30 days at a glance. Students with no entry still appear, so the teacher sees who has been missed.
create function public.hifz_overview(p_academy uuid)
returns table (student_id uuid, full_name text, last_entry_on date, last_sabaq_on date, days_30 integer, sabaq_lines_30 integer, weak_30 integer)
language plpgsql stable security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Asia/Karachi')::date;
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select m.user_id, coalesce(nullif(p.full_name, ''), 'Student'),
         max(e.entry_date), max(e.entry_date) filter (where e.kind = 'sabaq'),
         (count(distinct e.entry_date) filter (where e.entry_date > v_today - 30))::integer,
         (coalesce(sum(e.lines) filter (where e.kind = 'sabaq' and e.entry_date > v_today - 30), 0))::integer,
         (count(*) filter (where e.quality = 'weak' and e.entry_date > v_today - 30))::integer
  from public.memberships m
  left join public.profiles p on p.id = m.user_id
  left join public.hifz_entries e on e.academy_id = m.academy_id and e.student_id = m.user_id
  where m.academy_id = p_academy and m.role = 'student' and m.status = 'active'
  group by m.user_id, p.full_name, m.created_at
  order by lower(coalesce(nullif(p.full_name, ''), 'Student')), m.created_at;
end $$;

-- One student's diary for staff, newest first.
create function public.hifz_diary(p_academy uuid, p_student uuid, p_limit integer default 120)
returns table (id uuid, entry_date date, kind text, portion text, lines integer, quality text, mistakes integer, note text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'classes')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select e.id, e.entry_date, e.kind, e.portion, e.lines, e.quality, e.mistakes, e.note
  from public.hifz_entries e
  where e.academy_id = p_academy and e.student_id = p_student
  order by e.entry_date desc, case e.kind when 'sabaq' then 1 when 'sabqi' then 2 else 3 end
  limit least(greatest(coalesce(p_limit, 120), 1), 400);
end $$;

-- The signed-in student's own diary.
create function public.my_hifz(p_academy uuid, p_limit integer default 120)
returns table (id uuid, entry_date date, kind text, portion text, lines integer, quality text, mistakes integer, note text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.is_academy_student(p_academy) then return; end if;
  return query
  select e.id, e.entry_date, e.kind, e.portion, e.lines, e.quality, e.mistakes, e.note
  from public.hifz_entries e
  where e.academy_id = p_academy and e.student_id = auth.uid()
  order by e.entry_date desc, case e.kind when 'sabaq' then 1 when 'sabqi' then 2 else 3 end
  limit least(greatest(coalesce(p_limit, 120), 1), 400);
end $$;

-- A parent's view of the same diary, under the parent view's checks (active link, plan, student still active).
create function public.parent_child_hifz(p_link uuid, p_limit integer default 120)
returns table (id uuid, entry_date date, kind text, portion text, lines integer, quality text, mistakes integer, note text)
language plpgsql stable security definer set search_path = '' as $$
declare v_academy uuid; v_student uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select x.academy_id, x.student_id into v_academy, v_student from public.parent_link_access(p_link) x;
  if v_academy is null then return; end if;
  return query
  select e.id, e.entry_date, e.kind, e.portion, e.lines, e.quality, e.mistakes, e.note
  from public.hifz_entries e
  where e.academy_id = v_academy and e.student_id = v_student
  order by e.entry_date desc, case e.kind when 'sabaq' then 1 when 'sabqi' then 2 else 3 end
  limit least(greatest(coalesce(p_limit, 120), 1), 400);
end $$;

revoke execute on function
  public.save_hifz_entry(uuid, uuid, date, text, text, integer, text, integer, text), public.delete_hifz_entry(uuid), public.hifz_overview(uuid),
  public.hifz_diary(uuid, uuid, integer), public.my_hifz(uuid, integer), public.parent_child_hifz(uuid, integer)
from public, anon;
grant execute on function
  public.save_hifz_entry(uuid, uuid, date, text, text, integer, text, integer, text), public.delete_hifz_entry(uuid), public.hifz_overview(uuid),
  public.hifz_diary(uuid, uuid, integer), public.my_hifz(uuid, integer), public.parent_child_hifz(uuid, integer)
to authenticated;
