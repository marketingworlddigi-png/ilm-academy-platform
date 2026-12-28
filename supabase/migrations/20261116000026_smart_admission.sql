-- Migration 26: smart admission. A guided application (WhatsApp check, student details, course and timing, review) that
-- replaces the one-box "apply" form.
--
-- What changes:
--   * phone_verifications / verified_phones: a one-time code is sent to the applicant's WhatsApp number and checked here.
--     The database never sees the code, only a keyed hash made by the server (a six-digit code would be guessable from a plain
--     hash). A person gets 5 codes an hour, one a minute, and 5 tries per code. Nobody can write verified_phones directly, so a
--     number can only become "verified" by passing check_phone_verification.
--   * admissions.details: the extra answers the wizard collects (father's name, gender, date of birth, country, city, language,
--     class days, preferred time, profession, fee understanding). Cleaned and size-limited by clean_admission_details.
--   * admissions.whatsapp_verified: true when the number on the application is one this person has verified.
--   * submit_admission gets an optional p_details argument. Old five-argument calls keep working.
-- Adds tables, columns and functions; replaces one function; deletes no data. Safe to run once, after migration 25.

-- ------------------------------------------------------------------ 1. phone verification
create table public.phone_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  attempts integer not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index phone_verifications_user_idx on public.phone_verifications (user_id, created_at desc);
alter table public.phone_verifications enable row level security;   -- no policy: only the functions below read or write it
revoke all on public.phone_verifications from anon, authenticated;

create table public.verified_phones (
  user_id uuid not null references auth.users (id) on delete cascade,
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  verified_at timestamptz not null default now(),
  primary key (user_id, phone)
);
alter table public.verified_phones enable row level security;
create policy verified_phones_own on public.verified_phones for select to authenticated using (user_id = auth.uid());
revoke all on public.verified_phones from anon, authenticated;
grant select on public.verified_phones to authenticated;           -- writes only through check_phone_verification

create function public.start_phone_verification(p_phone text, p_code_hash text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in to continue' using errcode = '28000'; end if;
  if p_phone is null or p_phone !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'Enter the number with its country code, for example +923001234567' using errcode = '22023'; end if;
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' then raise exception 'Could not prepare a code' using errcode = '22023'; end if;
  if exists (select 1 from public.phone_verifications where user_id = auth.uid() and created_at > now() - interval '1 minute') then
    raise exception 'Wait a minute before asking for another code' using errcode = '55000';
  end if;
  if (select count(*) from public.phone_verifications where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many codes requested. Try again in an hour.' using errcode = '53400';
  end if;
  update public.phone_verifications set consumed_at = now() where user_id = auth.uid() and phone = p_phone and consumed_at is null;
  insert into public.phone_verifications (user_id, phone, code_hash, expires_at) values (auth.uid(), p_phone, p_code_hash, now() + interval '10 minutes');
end $$;

-- true = the number is now verified for this person; false = wrong code (the attempt is counted).
create function public.check_phone_verification(p_phone text, p_code_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v public.phone_verifications%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in to continue' using errcode = '28000'; end if;
  select * into v from public.phone_verifications
   where user_id = auth.uid() and phone = p_phone and consumed_at is null and expires_at > now()
   order by created_at desc limit 1 for update;
  if not found then raise exception 'That code has expired. Ask for a new one.' using errcode = '22023'; end if;
  if v.attempts >= 5 then
    raise exception 'Too many wrong tries. Ask for a new code.' using errcode = '53400';
  end if;
  if v.code_hash = p_code_hash then
    update public.phone_verifications set consumed_at = now(), attempts = attempts + 1 where id = v.id;
    insert into public.verified_phones (user_id, phone) values (auth.uid(), v.phone) on conflict (user_id, phone) do update set verified_at = now();
    return true;
  end if;
  update public.phone_verifications set attempts = attempts + 1 where id = v.id;
  return false;
end $$;

-- ------------------------------------------------------------------ 2. what the wizard collects
alter table public.admissions
  add column details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and pg_column_size(details) < 4000),
  add column whatsapp_verified boolean not null default false;

create function public.clean_admission_details(p jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  r jsonb := '{}'::jsonb;
  v text;
  d text;
  days text[] := array['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  picked jsonb := '[]'::jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return r; end if;

  v := nullif(trim(coalesce(p ->> 'father_name', '')), '');
  if v is not null then
    if char_length(v) > 120 then raise exception 'Keep the father''s name under 120 characters' using errcode = '22023'; end if;
    r := r || jsonb_build_object('father_name', v);
  end if;

  v := nullif(trim(coalesce(p ->> 'gender', '')), '');
  if v is not null then
    if v not in ('male', 'female') then raise exception 'Choose male or female' using errcode = '22023'; end if;
    r := r || jsonb_build_object('gender', v);
  end if;

  v := nullif(trim(coalesce(p ->> 'date_of_birth', '')), '');
  if v is not null then
    if v !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Enter the date of birth as day, month and year' using errcode = '22023'; end if;
    begin
      if v::date > current_date or v::date < date '1900-01-01' then raise exception 'x'; end if;
    exception when others then raise exception 'Enter a real date of birth' using errcode = '22023';
    end;
    r := r || jsonb_build_object('date_of_birth', v);
  end if;

  v := nullif(trim(coalesce(p ->> 'country', '')), '');
  if v is not null then
    if v !~ '^[A-Z]{2}$' then raise exception 'Choose the country' using errcode = '22023'; end if;
    r := r || jsonb_build_object('country', v);
  end if;

  v := nullif(trim(coalesce(p ->> 'city', '')), '');
  if v is not null then
    if char_length(v) > 80 then raise exception 'Keep the city under 80 characters' using errcode = '22023'; end if;
    r := r || jsonb_build_object('city', v);
  end if;

  v := nullif(trim(coalesce(p ->> 'language', '')), '');
  if v is not null then
    if v not in ('urdu', 'english', 'arabic', 'hindi', 'bangla', 'pashto', 'sindhi', 'punjabi') then raise exception 'Choose a teaching language from the list' using errcode = '22023'; end if;
    r := r || jsonb_build_object('language', v);
  end if;

  if jsonb_typeof(p -> 'class_days') = 'array' then
    for d in select lower(x) from jsonb_array_elements_text(p -> 'class_days') x loop
      if not (d = any (days)) then raise exception 'Choose class days from Monday to Sunday' using errcode = '22023'; end if;
      if not picked @> to_jsonb(d) then picked := picked || to_jsonb(d); end if;
    end loop;
    if jsonb_array_length(picked) > 0 then r := r || jsonb_build_object('class_days', picked); end if;
  end if;

  v := nullif(trim(coalesce(p ->> 'preferred_time', '')), '');
  if v is not null then
    if v !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'Choose a class time' using errcode = '22023'; end if;
    r := r || jsonb_build_object('preferred_time', v);
  end if;

  v := nullif(trim(coalesce(p ->> 'profession', '')), '');
  if v is not null then
    if char_length(v) > 80 then raise exception 'Keep the profession under 80 characters' using errcode = '22023'; end if;
    r := r || jsonb_build_object('profession', v);
  end if;

  v := nullif(trim(coalesce(p ->> 'fee_choice', '')), '');
  if v is not null then
    if v not in ('agree', 'group_class', 'discuss') then raise exception 'Choose one of the fee options' using errcode = '22023'; end if;
    r := r || jsonb_build_object('fee_choice', v);
  end if;

  return r;
end $$;

-- ------------------------------------------------------------------ 3. submit_admission, with the extra answers
drop function public.submit_admission(uuid, uuid, text, text, text);

create function public.submit_admission(p_academy uuid, p_course uuid, p_name text, p_phone text, p_message text default null, p_details jsonb default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_name text := trim(coalesce(p_name, ''));
  v_phone text := trim(coalesce(p_phone, ''));
  v_msg text := nullif(trim(coalesce(p_message, '')), '');
  v_details jsonb := public.clean_admission_details(p_details);
  v_verified boolean;
begin
  if auth.uid() is null then raise exception 'Sign in to apply' using errcode = '28000'; end if;
  if char_length(v_name) not between 2 and 120 then raise exception 'Enter your full name' using errcode = '22023'; end if;
  if v_phone !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'Enter a phone or WhatsApp number the academy can reach you on' using errcode = '22023'; end if;
  if v_msg is not null and char_length(v_msg) > 1000 then raise exception 'Keep the message under 1000 characters' using errcode = '22023'; end if;
  if not exists (select 1 from public.academies where id = p_academy and status = 'active' and deleted_at is null and admissions_open) then
    raise exception 'This academy is not taking applications right now' using errcode = '55000';
  end if;
  if not public.academy_is_live(p_academy) then raise exception 'This academy is not taking applications right now' using errcode = '55000'; end if;
  if p_course is not null then
    if not exists (select 1 from public.courses where id = p_course and academy_id = p_academy and status = 'published' and deleted_at is null) then
      raise exception 'Course not found' using errcode = 'P0002';
    end if;
    if exists (select 1 from public.enrollments where course_id = p_course and user_id = auth.uid() and status = 'active') then
      raise exception 'You are already enrolled in this course' using errcode = '23505';
    end if;
  end if;
  if exists (select 1 from public.memberships where academy_id = p_academy and user_id = auth.uid() and role = 'student' and status in ('suspended', 'removed')) then
    raise exception 'You cannot apply to this academy. Contact the academy.' using errcode = '42501';
  end if;
  if (select count(*) from public.admissions where academy_id = p_academy and user_id = auth.uid() and status in ('new', 'contacted')) >= 5 then
    raise exception 'You have several open applications here already. Wait for the academy to reply.' using errcode = '53400';
  end if;
  if exists (select 1 from public.admissions where academy_id = p_academy and user_id = auth.uid() and status in ('new', 'contacted')
             and course_id is not distinct from p_course) then
    raise exception 'You have already applied. The academy will contact you.' using errcode = '23505';
  end if;
  v_verified := exists (select 1 from public.verified_phones
                         where user_id = auth.uid() and phone = '+' || regexp_replace(v_phone, '[^0-9]', '', 'g'));
  insert into public.admissions (academy_id, course_id, user_id, full_name, phone, message, details, whatsapp_verified)
  values (p_academy, p_course, auth.uid(), v_name, v_phone, v_msg, v_details, v_verified) returning id into v_id;
  return v_id;
end $$;

revoke execute on function public.start_phone_verification(text, text), public.check_phone_verification(text, text),
  public.submit_admission(uuid, uuid, text, text, text, jsonb), public.clean_admission_details(jsonb) from public, anon;
grant execute on function public.start_phone_verification(text, text), public.check_phone_verification(text, text),
  public.submit_admission(uuid, uuid, text, text, text, jsonb) to authenticated;
