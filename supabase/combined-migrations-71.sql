-- Migration 71 for the Ilm Academy Platform: every student gets a roll number (for example AHQA-0042), given automatically and never changed.
-- Paste all of this into the Supabase SQL editor and run it. It is safe to run twice.

-- ===== 20261231000071_student_roll_numbers.sql =====
-- Migration 71: every student gets a roll number.
--
-- Schools and madrasas give each pupil a number that follows them: it is on the register, the report card, the receipt and the
-- teacher's roster, and it is what a parent quotes on the phone. This gives every student of an academy one, automatically.
--
--   * A roll number is a running serial inside one academy (1, 2, 3 ...) and is never reused, even if the student leaves.
--   * The readable form is a short academy code plus the serial, for example AHQA-0042. The code comes from the academy's name
--     the first time a number is given out and is then fixed, so renaming the academy later does not change anyone's number.
--   * It is given when a student record is created: by the academy adding them, by the spreadsheet import, when someone waiting
--     for their first sign-in signs in, when a student joins on their own, and by the team's direct add. One trigger on
--     memberships covers all of them, so no other function needed to change.
--   * A trial-class request is only an enquiry, not a student record, so it has no number until the person becomes a student.
--   * Someone on the waiting list has no account yet, so no student record yet: their number is given at their first sign-in.
--   * Nobody can change a number afterwards, not even staff editing the row: the trigger puts the old value back.
--   * Students who are already in the academy are numbered now, oldest first.

alter table public.memberships add column if not exists roll_no integer check (roll_no is null or roll_no > 0);
alter table public.memberships add column if not exists roll_code text check (roll_code is null or char_length(roll_code) between 3 and 20);
create unique index if not exists memberships_roll_unique on public.memberships (academy_id, roll_no) where roll_no is not null;

-- The next number for each academy, and the code its numbers carry. No one reads or writes this table directly.
create table if not exists public.academy_roll_counters (
  academy_id uuid primary key references public.academies (id) on delete cascade,
  next_no integer not null default 1 check (next_no > 0),
  code_prefix text not null check (code_prefix ~ '^[A-Z0-9]{2,5}$')
);
alter table public.academy_roll_counters enable row level security;
revoke all on public.academy_roll_counters from anon, authenticated;

-- "Al Hikma Quran Academy" becomes AHQA: the first letter of each word, at most five. A name with too few Latin letters
-- (for example one written in Urdu) falls back to its first three letters, then to STU.
create or replace function public.roll_prefix(p_name text) returns text
language sql immutable set search_path = '' as $$
  select case
    when char_length(s.initials) >= 2 then left(s.initials, 5)
    when char_length(s.first3) >= 2 then s.first3
    else 'STU'
  end
  from (
    select coalesce(string_agg(upper(left(w, 1)), ''), '') as initials,
           upper(left(regexp_replace(coalesce(p_name, ''), '[^A-Za-z0-9]', '', 'g'), 3)) as first3
    from regexp_split_to_table(regexp_replace(coalesce(p_name, ''), '[^A-Za-z0-9 ]', ' ', 'g'), '\s+') as w
    where w <> ''
  ) s;
$$;

-- Takes the next number for an academy. The counter row is locked by the write, so two students added at the same moment
-- never get the same number. Internal: only the trigger below calls it.
create or replace function public.next_roll_number(p_academy uuid) returns table (n integer, code text)
language plpgsql security definer set search_path = '' as $$
declare v_prefix text; v_no integer;
begin
  select public.roll_prefix(a.name) into v_prefix from public.academies a where a.id = p_academy;
  insert into public.academy_roll_counters as c (academy_id, next_no, code_prefix) values (p_academy, 2, coalesce(v_prefix, 'STU'))
  on conflict (academy_id) do update set next_no = c.next_no + 1
  returning c.next_no - 1, c.code_prefix into v_no, v_prefix;
  return query select v_no, v_prefix || '-' || case when v_no < 10000 then lpad(v_no::text, 4, '0') else v_no::text end;
end $$;
revoke all on function public.next_roll_number(uuid) from public, anon, authenticated;

create or replace function public.memberships_roll_number() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_no integer; v_code text;
begin
  if new.role <> 'student' then new.roll_no := null; new.roll_code := null; return new; end if;
  if tg_op = 'UPDATE' and old.roll_no is not null then
    new.roll_no := old.roll_no; new.roll_code := old.roll_code; return new;   -- a number, once given, stays
  end if;
  if tg_op = 'INSERT' and exists (select 1 from public.memberships m where m.academy_id = new.academy_id and m.user_id = new.user_id and m.role = new.role) then
    new.roll_no := null; new.roll_code := null; return new;   -- "insert ... on conflict do update" on an existing student: no new number is used up
  end if;
  select r.n, r.code into v_no, v_code from public.next_roll_number(new.academy_id) r;
  new.roll_no := v_no; new.roll_code := v_code;
  return new;
end $$;
revoke all on function public.memberships_roll_number() from public, anon, authenticated;

drop trigger if exists memberships_roll on public.memberships;
create trigger memberships_roll before insert or update on public.memberships for each row execute function public.memberships_roll_number();

-- Number the students who are already here, oldest first. Touching the row lets the trigger above give the number.
do $$
declare r record;
begin
  for r in select id from public.memberships where role = 'student' and roll_no is null order by created_at, id loop
    update public.memberships set status = status where id = r.id;
  end loop;
end $$;

-- The Students list carries the number. A new last column changes the result type, so the old version is dropped first.
drop function if exists public.academy_students(uuid);
create function public.academy_students(p_academy uuid)
returns table (user_id uuid, full_name text, email text, gender text, country text, phone text, status public.membership_status,
               joined_at timestamptz, course_count integer, lessons_done integer, last_active timestamptz, roll_code text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'students')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select m.user_id, p.full_name, u.email::text, coalesce(m.gender, p.gender), p.country, m.phone, m.status, m.created_at,
    (select count(*)::integer from public.enrollments e join public.courses c on c.id = e.course_id
       where c.academy_id = p_academy and e.user_id = m.user_id and e.status = 'active'),
    (select count(*)::integer from public.lesson_progress lp join public.courses c on c.id = lp.course_id
       where c.academy_id = p_academy and lp.user_id = m.user_id and lp.completed_at is not null),
    (select max(lp.updated_at) from public.lesson_progress lp join public.courses c on c.id = lp.course_id
       where c.academy_id = p_academy and lp.user_id = m.user_id),
    m.roll_code
  from public.memberships m
  left join public.profiles p on p.id = m.user_id
  left join auth.users u on u.id = m.user_id
  where m.academy_id = p_academy and m.role = 'student'
  order by m.created_at desc;
end $$;
revoke execute on function public.academy_students(uuid) from public, anon;
grant execute on function public.academy_students(uuid) to authenticated;

-- A teacher (or anyone who runs the batch) sees the roll numbers next to the names on the roster and the attendance sheet. Teachers cannot
-- read other students' records directly, so this small function hands over only the numbers of the students who are in that one batch,
-- behind the same check as the roster itself.
create or replace function public.batch_roll_codes(p_batch uuid)
returns table (student_id uuid, roll_code text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_run_batch(p_batch) then raise exception 'Batch not found' using errcode = 'P0002'; end if;
  return query
  select bs.student_id, m.roll_code
  from public.batch_students bs
  join public.academy_batches b on b.id = bs.batch_id
  join public.memberships m on m.academy_id = b.academy_id and m.user_id = bs.student_id and m.role = 'student'
  where bs.batch_id = p_batch and m.roll_code is not null;
end $$;
revoke execute on function public.batch_roll_codes(uuid) from public, anon;
grant execute on function public.batch_roll_codes(uuid) to authenticated;
