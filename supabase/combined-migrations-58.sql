-- Migration 58 for the Ilm Academy Platform: refer a family. Run once in the Supabase SQL editor.
-- Run it only after migrations 1 to 57 are applied. It adds four tables and the functions behind the referral program: a student's
-- family shares a personal code, and when a new family asks for a trial with it and later pays a first fee, BOTH families get a
-- percentage off one month's fees. The program is OFF for every academy until the owner switches it on. Nothing existing is changed or
-- deleted, and no existing permission changes. Two small triggers on fee payments only act once the program is switched on.
-- Safe to run twice.

-- ===== 20261229000058_referrals.sql =====
-- Migration 58: refer a family. A student's family can share a personal code. When a new family asks for a trial with that code and later
-- pays their first fee, BOTH families get a credit: a percentage off one month's fee (the owner chooses the percentage; the program is
-- off until the owner switches it on).
--
-- This changes what students owe, so the rules live in the database:
--   * The program is off by default. Nothing is linked, rewarded or spent while it is off, and nobody sees a code.
--   * A referral is only linked when the code is real, the program is on, the code owner is still a student, the new family's email is not
--     the code owner's, and that email has not paid this academy before. A wrong or unusable code never blocks the trial request itself.
--   * The reward is given once, when the new family's first fee payment is approved (whether the academy recorded it or approved the
--     family's proof). A failure in the reward step can never stop a payment from being approved.
--   * Each credit is a percentage off ONE fee instalment that has no discount, no sent payment and no approved payment yet. It leaves at
--     least 1.00 to pay, expires after 12 months, and comes back if the fee it was used on is cancelled.
--   * Only the owner and full administrators switch the program on or off and change the percentage. A snapshot of the percentage is
--     kept on each referral, so changing it later never changes a reward already promised.
--   * Families never see each other's names: a student sees their own code, how many referrals are waiting or done, and their credits.
-- Clients never read or write these tables directly; every read and change goes through a function below.
-- Safe to run twice: tables, indexes and functions are created only if missing or replaced, and nothing is deleted.

-- ----------------------------------------------------------------------------------------------------------------- tables
create table if not exists public.referral_settings (
  academy_id uuid primary key references public.academies (id) on delete cascade,
  enabled boolean not null default false,
  reward_percent integer not null default 20 check (reward_percent between 5 and 50),
  updated_at timestamptz not null default now()
);
drop trigger if exists referral_settings_touch on public.referral_settings;
create trigger referral_settings_touch before update on public.referral_settings for each row execute function public.touch_updated_at();

create table if not exists public.referral_codes (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9]{8}$'),
  created_at timestamptz not null default now(),
  unique (academy_id, code),
  unique (academy_id, student_id)
);

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  referrer_id uuid not null references auth.users (id) on delete cascade,
  enquiry_id uuid unique references public.enquiries (id) on delete set null,
  referred_name text not null check (char_length(referred_name) between 1 and 120),
  referred_email text check (referred_email is null or char_length(referred_email) <= 254),
  referred_student_id uuid references auth.users (id) on delete set null,
  percent integer not null check (percent between 5 and 50),
  status text not null default 'requested' check (status in ('requested', 'rewarded', 'declined')),
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now(),
  rewarded_at timestamptz,
  check (status <> 'rewarded' or rewarded_at is not null)
);
create index if not exists referrals_academy_idx on public.referrals (academy_id, status, created_at desc);
create index if not exists referrals_referrer_idx on public.referrals (referrer_id, created_at desc);
-- One new family can be referred once: the first code they used wins.
create unique index if not exists referrals_one_per_family on public.referrals (academy_id, referred_email)
  where referred_email is not null and status in ('requested', 'rewarded');

create table if not exists public.referral_credits (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  referral_id uuid not null references public.referrals (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('referrer', 'new_family')),
  percent integer not null check (percent between 5 and 50),
  expires_at timestamptz not null,
  used_fee_id uuid references public.student_fees (id) on delete set null,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  unique (referral_id, role)
);
create index if not exists referral_credits_student_idx on public.referral_credits (student_id, academy_id, created_at desc);

alter table public.referral_settings enable row level security;
alter table public.referral_codes enable row level security;
alter table public.referrals enable row level security;
alter table public.referral_credits enable row level security;
revoke all on public.referral_settings, public.referral_codes, public.referrals, public.referral_credits from anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------- helpers
-- A short code people can read out loud: no 0/O, 1/I/L.
create or replace function public.referral_new_code() returns text
language plpgsql volatile set search_path = '' as $$
declare v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; v_code text := ''; i integer;
begin
  for i in 1..8 loop
    v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::integer, 1);
  end loop;
  return v_code;
end $$;

-- Owner or a full administrator (no limited scopes), or a platform admin.
create or replace function public.referral_is_full_admin(p_academy uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_super_admin() or exists (
    select 1 from public.memberships m
    where m.academy_id = p_academy and m.user_id = auth.uid() and m.status = 'active'
      and (m.role = 'academy_owner' or (m.role = 'academy_admin' and m.scopes is null))
  );
$$;

create or replace function public.referral_is_active_student(p_academy uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m where m.academy_id = p_academy and m.user_id = p_user and m.role = 'student' and m.status = 'active');
$$;

-- Give both families their credit. Safe to call twice: only a referral still waiting is rewarded, once.
create or replace function public.referral_grant_credits(p_referral uuid, p_new_student uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare r public.referrals%rowtype; v_expires timestamptz := now() + interval '12 months'; v_ids uuid[] := '{}'; v_id uuid; v_who uuid[] := '{}';
begin
  select * into r from public.referrals where id = p_referral for update;
  if not found or r.status <> 'requested' then return false; end if;
  if p_new_student is null or p_new_student = r.referrer_id then return false; end if;

  update public.referrals set status = 'rewarded', rewarded_at = now(), referred_student_id = p_new_student where id = r.id;

  if public.referral_is_active_student(r.academy_id, r.referrer_id) then
    insert into public.referral_credits (academy_id, referral_id, student_id, role, percent, expires_at)
    values (r.academy_id, r.id, r.referrer_id, 'referrer', r.percent, v_expires) returning id into v_id;
    v_ids := v_ids || v_id; v_who := v_who || r.referrer_id;
  end if;
  insert into public.referral_credits (academy_id, referral_id, student_id, role, percent, expires_at)
  values (r.academy_id, r.id, p_new_student, 'new_family', r.percent, v_expires) returning id into v_id;
  v_ids := v_ids || v_id; v_who := v_who || p_new_student;

  for i in 1..cardinality(v_ids) loop
    perform public.notify_users(r.academy_id, array[v_who[i]], 'general', 'You have a referral credit',
      r.percent || '% off one month of fees. Use it on your fees page before ' || to_char(v_expires, 'FMDD Mon YYYY') || '.',
      jsonb_build_object('percent', r.percent), '/learn/fees', 'referral-credit:' || v_ids[i], true);
  end loop;

  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), r.academy_id, 'referral.rewarded', 'referral', r.id::text, jsonb_build_object('percent', r.percent, 'credits', cardinality(v_ids)));
  return true;
end $$;

-- ------------------------------------------------------------------------------------------------------- the reward trigger
-- Runs after any fee payment becomes approved. It never stops the payment: whatever goes wrong here is only a warning in the log.
create or replace function public.referral_on_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r public.referrals%rowtype;
begin
  begin
    if not exists (select 1 from public.referral_settings where academy_id = new.academy_id and enabled) then return null; end if;
    select rf.* into r
    from public.referrals rf
    where rf.academy_id = new.academy_id and rf.status = 'requested' and rf.referrer_id <> new.student_id
      and (rf.referred_student_id = new.student_id
           or (rf.referred_student_id is null and rf.referred_email is not null
               and rf.referred_email = (select lower(au.email) from auth.users au where au.id = new.student_id)))
      -- A family that had already paid before the referral was made is not a new family.
      and not exists (select 1 from public.fee_payments p
                      where p.academy_id = new.academy_id and p.student_id = new.student_id and p.status = 'approved'
                        and p.id <> new.id and p.created_at < rf.created_at)
    order by rf.created_at limit 1;
    if found then perform public.referral_grant_credits(r.id, new.student_id); end if;
  exception when others then
    raise warning 'referral reward skipped: %', sqlerrm;
  end;
  return null;
end $$;

drop trigger if exists fee_payments_referral_ins on public.fee_payments;
drop trigger if exists fee_payments_referral_upd on public.fee_payments;
create trigger fee_payments_referral_ins after insert on public.fee_payments
  for each row when (new.status = 'approved') execute function public.referral_on_payment();
create trigger fee_payments_referral_upd after update of status on public.fee_payments
  for each row when (new.status = 'approved' and old.status is distinct from 'approved') execute function public.referral_on_payment();

-- ----------------------------------------------------------------------------------------------------- the trial request
-- The same as submit_enquiry, plus an optional referral code. Returns {id, ref} where ref says what happened to the code:
-- none (no code given), linked, or unknown (the request still went through; the code could not be used).
create or replace function public.submit_enquiry_with_referral(
  p_slug text, p_name text, p_phone text, p_email text, p_message text, p_course uuid default null, p_ref text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid; v_state text := 'none'; v_code text := upper(regexp_replace(coalesce(p_ref, ''), '[^A-Za-z0-9]', '', 'g'));
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), ''); a public.academies%rowtype; s public.referral_settings%rowtype; c public.referral_codes%rowtype;
begin
  v_id := public.submit_enquiry(p_slug, p_name, p_phone, p_email, p_message, p_course);
  if v_code = '' then return jsonb_build_object('id', v_id, 'ref', v_state); end if;
  v_state := 'unknown';
  begin
    select * into a from public.academies where slug = lower(coalesce(p_slug, '')) and status = 'active' and deleted_at is null;
    if found then select * into s from public.referral_settings where academy_id = a.id and enabled; end if;
    if found then select * into c from public.referral_codes where academy_id = a.id and code = v_code; end if;
    if found
       and public.referral_is_active_student(a.id, c.student_id)
       and c.student_id is distinct from auth.uid()
       and (v_email is null or v_email is distinct from (select lower(au.email) from auth.users au where au.id = c.student_id))
       and (select count(*) from public.referrals where academy_id = a.id and referrer_id = c.student_id and status = 'requested') < 50
       and (v_email is null or not exists (
              select 1 from public.fee_payments p join auth.users au on au.id = p.student_id
              where p.academy_id = a.id and p.status = 'approved' and lower(au.email) = v_email))
    then
      insert into public.referrals (academy_id, referrer_id, enquiry_id, referred_name, referred_email, percent)
      values (a.id, c.student_id, v_id, left(trim(p_name), 120), v_email, s.reward_percent);
      v_state := 'linked';
    end if;
  exception when others then
    v_state := 'unknown';
  end;
  return jsonb_build_object('id', v_id, 'ref', v_state);
end $$;

-- ---------------------------------------------------------------------------------------------------------------- settings
-- Whether the program is on and its percentage. Any student of the academy, its fee staff and platform admins can read it.
create or replace function public.referral_program(p_academy uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.referral_settings%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees') or public.has_scope(p_academy, 'admissions') or public.is_academy_student(p_academy)) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into s from public.referral_settings where academy_id = p_academy;
  return jsonb_build_object('enabled', coalesce(s.enabled, false), 'percent', coalesce(s.reward_percent, 20));
end $$;

create or replace function public.save_referral_settings(p_academy uuid, p_enabled boolean, p_percent integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.referral_is_full_admin(p_academy) then raise exception 'Only the owner or a full administrator can change this' using errcode = '42501'; end if;
  if p_enabled is null then raise exception 'Choose on or off' using errcode = '22023'; end if;
  if p_percent is null or p_percent not between 5 and 50 then raise exception 'The credit must be between 5%% and 50%%' using errcode = '22023'; end if;
  insert into public.referral_settings (academy_id, enabled, reward_percent) values (p_academy, p_enabled, p_percent)
  on conflict (academy_id) do update set enabled = excluded.enabled, reward_percent = excluded.reward_percent;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'referral.settings_saved', 'academy', p_academy::text, jsonb_build_object('enabled', p_enabled, 'percent', p_percent));
end $$;

-- --------------------------------------------------------------------------------------------------------------- students
-- The student's own code, made the first time they ask. Only while the program is on.
create or replace function public.my_referral_code(p_academy uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_code text; v_tries integer := 0;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.referral_is_active_student(p_academy, auth.uid()) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.referral_settings where academy_id = p_academy and enabled) then
    raise exception 'Referrals are not switched on for this academy' using errcode = '55000';
  end if;
  select code into v_code from public.referral_codes where academy_id = p_academy and student_id = auth.uid();
  if v_code is not null then return v_code; end if;
  loop
    v_code := public.referral_new_code();
    begin
      insert into public.referral_codes (academy_id, student_id, code) values (p_academy, auth.uid(), v_code);
      return v_code;
    exception when unique_violation then
      select code into v_code from public.referral_codes where academy_id = p_academy and student_id = auth.uid();
      if v_code is not null then return v_code; end if;
      v_tries := v_tries + 1;
      if v_tries > 10 then raise exception 'Could not make a code just now. Please try again.' using errcode = '55000'; end if;
    end;
  end loop;
end $$;

-- The student's own referrals: when and how far each got, never who.
create or replace function public.my_referrals(p_academy uuid) returns table (created_at timestamptz, status text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.is_academy_student(p_academy) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
    select r.created_at, case r.status when 'requested' then 'waiting' when 'rewarded' then 'rewarded' else 'closed' end
    from public.referrals r where r.academy_id = p_academy and r.referrer_id = auth.uid()
    order by r.created_at desc limit 100;
end $$;

-- The student's credits and where each stands.
create or replace function public.my_referral_credits(p_academy uuid)
returns table (credit_id uuid, percent integer, role text, expires_at timestamptz, state text, used_title text, used_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.is_academy_student(p_academy) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
    select c.id, c.percent, c.role, c.expires_at,
           case when f.id is not null and f.cancelled_at is null then 'used' when c.expires_at <= now() then 'expired' else 'available' end,
           case when f.id is not null and f.cancelled_at is null then f.title end,
           case when f.id is not null and f.cancelled_at is null then c.used_at end
    from public.referral_credits c
    left join public.student_fees f on f.id = c.used_fee_id
    where c.academy_id = p_academy and c.student_id = auth.uid()
    order by c.created_at desc limit 100;
end $$;

-- Spend a credit on one fee instalment of the student's own.
create or replace function public.use_referral_credit(p_fee uuid, p_credit uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare f public.student_fees%rowtype; c public.referral_credits%rowtype; v_disc integer; v_used boolean;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into f from public.student_fees where id = p_fee for update;
  if not found or f.student_id <> auth.uid() then raise exception 'Fee not found' using errcode = 'P0002'; end if;
  select * into c from public.referral_credits where id = p_credit for update;
  if not found or c.student_id <> auth.uid() or c.academy_id <> f.academy_id then raise exception 'Credit not found' using errcode = 'P0002'; end if;
  if f.cancelled_at is not null then raise exception 'This fee was cancelled' using errcode = '55000'; end if;
  v_used := c.used_fee_id is not null and exists (select 1 from public.student_fees x where x.id = c.used_fee_id and x.cancelled_at is null);
  if v_used then raise exception 'This credit has already been used' using errcode = '55000'; end if;
  if c.expires_at <= now() then raise exception 'This credit has expired' using errcode = '55000'; end if;
  if f.discount_paisa > 0 then raise exception 'This fee already has a discount, so a credit cannot be added' using errcode = '55000'; end if;
  if exists (select 1 from public.fee_payments p where p.fee_id = f.id and p.status in ('pending', 'approved')) then
    raise exception 'A payment has already been sent for this fee, so a credit cannot be added' using errcode = '55000';
  end if;
  v_disc := least(floor(f.amount_paisa * c.percent / 100.0)::integer, f.amount_paisa - 100);
  if v_disc < 1 then raise exception 'This fee is too small to take a credit' using errcode = '55000'; end if;

  update public.student_fees set discount_paisa = v_disc, discount_note = 'Referral credit: ' || c.percent || '% off' where id = f.id;
  update public.referral_credits set used_fee_id = f.id, used_at = now() where id = c.id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), f.academy_id, 'referral.credit_used', 'student_fee', f.id::text, jsonb_build_object('credit', c.id, 'percent', c.percent, 'discount_paisa', v_disc, 'currency', f.currency));
  return jsonb_build_object('discount_paisa', v_disc, 'percent', c.percent, 'currency', f.currency);
end $$;

-- ------------------------------------------------------------------------------------------------------------------- staff
create or replace function public.referral_list(p_academy uuid, p_limit integer default 200)
returns table (id uuid, referred_name text, referred_email text, referrer_name text, status text, percent integer, matched boolean, note text, created_at timestamptz, rewarded_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
    select r.id, r.referred_name, r.referred_email, coalesce(nullif(pr.full_name, ''), 'Student'), r.status, r.percent, r.referred_student_id is not null, r.note, r.created_at, r.rewarded_at
    from public.referrals r
    left join public.profiles pr on pr.id = r.referrer_id
    where r.academy_id = p_academy
    order by case r.status when 'requested' then 0 else 1 end, r.created_at desc
    limit greatest(1, least(coalesce(p_limit, 200), 500));
end $$;

create or replace function public.decline_referral(p_referral uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.referrals%rowtype; v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into r from public.referrals where id = p_referral for update;
  if not found or not (public.is_super_admin() or public.has_scope(r.academy_id, 'fees')) then raise exception 'Referral not found' using errcode = 'P0002'; end if;
  if r.status <> 'requested' then raise exception 'Only a referral that is still waiting can be declined' using errcode = '55000'; end if;
  if v_reason is not null and char_length(v_reason) > 300 then raise exception 'Keep the note under 300 characters' using errcode = '22023'; end if;
  update public.referrals set status = 'declined', note = v_reason where id = r.id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), r.academy_id, 'referral.declined', 'referral', r.id::text, jsonb_build_object('note', v_reason));
end $$;

-- For a family that asked for a trial with a different email from the one on their student account: tell the academy which student it is.
-- If that student has already paid since the referral was made, the credits are given straight away.
create or replace function public.link_referral_student(p_referral uuid, p_student_email text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare r public.referrals%rowtype; v_email text := nullif(lower(trim(coalesce(p_student_email, ''))), ''); v_student uuid; v_paid boolean := false;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into r from public.referrals where id = p_referral for update;
  if not found or not (public.is_super_admin() or public.has_scope(r.academy_id, 'fees')) then raise exception 'Referral not found' using errcode = 'P0002'; end if;
  if r.status <> 'requested' then raise exception 'Only a referral that is still waiting can be matched' using errcode = '55000'; end if;
  if v_email is null then raise exception 'Enter the email on the student account' using errcode = '22023'; end if;
  select au.id into v_student from auth.users au where lower(au.email) = v_email;
  if v_student is null or not public.referral_is_active_student(r.academy_id, v_student) then
    raise exception 'No student of this academy has that email' using errcode = 'P0002';
  end if;
  if v_student = r.referrer_id then raise exception 'A family cannot refer itself' using errcode = '22023'; end if;
  if exists (select 1 from public.fee_payments p where p.academy_id = r.academy_id and p.student_id = v_student and p.status = 'approved' and p.created_at < r.created_at) then
    raise exception 'This student paid before the referral was made, so they are not a new family' using errcode = '55000';
  end if;
  update public.referrals set referred_student_id = v_student where id = r.id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), r.academy_id, 'referral.matched', 'referral', r.id::text, jsonb_build_object('student', v_student));
  select exists (select 1 from public.fee_payments p where p.academy_id = r.academy_id and p.student_id = v_student and p.status = 'approved') into v_paid;
  if v_paid and exists (select 1 from public.referral_settings where academy_id = r.academy_id and enabled) then
    return public.referral_grant_credits(r.id, v_student);
  end if;
  return false;
end $$;

-- ---------------------------------------------------------------------------------------------------------------- access
revoke all on function
  public.referral_new_code(), public.referral_is_full_admin(uuid), public.referral_is_active_student(uuid, uuid), public.referral_grant_credits(uuid, uuid), public.referral_on_payment(),
  public.submit_enquiry_with_referral(text, text, text, text, text, uuid, text),
  public.referral_program(uuid), public.save_referral_settings(uuid, boolean, integer),
  public.my_referral_code(uuid), public.my_referrals(uuid), public.my_referral_credits(uuid), public.use_referral_credit(uuid, uuid),
  public.referral_list(uuid, integer), public.decline_referral(uuid, text), public.link_referral_student(uuid, text)
from public, anon, authenticated;
grant execute on function public.submit_enquiry_with_referral(text, text, text, text, text, uuid, text) to anon, authenticated;
grant execute on function
  public.referral_program(uuid), public.save_referral_settings(uuid, boolean, integer),
  public.my_referral_code(uuid), public.my_referrals(uuid), public.my_referral_credits(uuid), public.use_referral_credit(uuid, uuid),
  public.referral_list(uuid, integer), public.decline_referral(uuid, text), public.link_referral_student(uuid, text)
to authenticated;
