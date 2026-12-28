-- Migration 43: discount codes. An academy makes codes (for example SIBLING10: 10% off, or EID500: Rs 500 off), optionally for one
-- course, with an end date and a limit on how many students may use it. A student who has been given a code types it on their fees
-- page and the discount is applied to the fee. The academy sees every use.
--
-- This changes what a student owes, so the rules are strict and live in the database:
--   * A code only ever lowers a fee that has not been touched yet: no discount on it already and no payment sent or approved.
--   * A code applies to a whole charge at once (all the instalments of one fee), so a student cannot use one code on one instalment
--     and again on the next.
--   * One student can use one code once, and a charge can carry one code.
--   * A fee is never made free: at least Rs 1 is left on each instalment.
--   * The academy's fee staff (owner, full administrators, the "fees" scope) make and manage codes. A code cannot be deleted once
--     used (turn it off instead), so the record of who got what stays.
-- Clients can only read what they are allowed to see; every change goes through a function.

-- ----------------------------------------------------------------------------------------------------------------- tables
create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9]{4,20}$'),
  label text not null check (char_length(label) between 2 and 80),
  kind text not null check (kind in ('percent', 'fixed')),
  value integer not null check (value > 0),
  course_id uuid references public.courses (id) on delete cascade,   -- a code for one course goes with that course; it never turns into a code for everything
  valid_until date,
  max_redemptions integer check (max_redemptions is null or max_redemptions between 1 and 100000),
  active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A percentage can be 1 to 99 (never the whole fee); a fixed amount is Rs 1 to Rs 5,000,000, stored in paisa.
  check ((kind = 'percent' and value between 1 and 99) or (kind = 'fixed' and value between 100 and 500000000)),
  unique (academy_id, code)
);
create index coupons_academy_idx on public.coupons (academy_id, created_at desc);
create trigger coupons_touch before update on public.coupons for each row execute function public.touch_updated_at();

create table public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons (id) on delete cascade,
  academy_id uuid not null references public.academies (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  charge_id uuid not null,                       -- the charge (student_fees.charge_id) the discount was applied to
  fees_count integer not null check (fees_count >= 1),
  discount_paisa integer not null check (discount_paisa > 0),
  created_at timestamptz not null default now(),
  unique (coupon_id, student_id),                -- one student, one use of a code
  unique (student_id, charge_id)                 -- one code on one charge
);
create index coupon_redemptions_academy_idx on public.coupon_redemptions (academy_id, created_at desc);

alter table public.coupons enable row level security;
alter table public.coupon_redemptions enable row level security;
create policy coupons_read on public.coupons for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'fees'));
create policy coupon_redemptions_read on public.coupon_redemptions for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'fees'));
revoke all on public.coupons, public.coupon_redemptions from anon, authenticated;
grant select on public.coupons, public.coupon_redemptions to authenticated;

-- ---------------------------------------------------------------------------------------------------------------- helpers
-- How many times a code stands: uses whose charge was later cancelled no longer count. (Defined first: coupon_state calls it.)
create function public.coupon_used(p_coupon uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.coupon_redemptions r
  where r.coupon_id = p_coupon and exists (
    select 1 from public.student_fees f where f.charge_id = r.charge_id and f.student_id = r.student_id and f.cancelled_at is null);
$$;

-- Is this code usable right now (on, not past its date, not used up)? No permission check: callers add it.
create function public.coupon_state(c public.coupons)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when not c.active then 'off'
    when c.valid_until is not null and c.valid_until < public.local_today() then 'expired'
    when c.max_redemptions is not null and public.coupon_used(c.id) >= c.max_redemptions then 'used_up'
    else 'active' end;
$$;
revoke all on function public.coupon_state(public.coupons), public.coupon_used(uuid) from public, anon, authenticated;

-- --------------------------------------------------------------------------------------------------------------- staff side
create function public.create_coupon(
  p_academy uuid, p_code text, p_label text, p_kind text, p_value integer, p_course uuid default null, p_valid_until date default null, p_max integer default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_code text := upper(regexp_replace(coalesce(p_code, ''), '[[:space:]-]', '', 'g')); v_label text := nullif(trim(coalesce(p_label, '')), ''); v_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v_code !~ '^[A-Z0-9]{4,20}$' then raise exception 'The code must be 4 to 20 letters and numbers, with no spaces' using errcode = '22023'; end if;
  if v_label is null or char_length(v_label) not between 2 and 80 then raise exception 'Give the code a name of 2 to 80 characters' using errcode = '22023'; end if;
  if p_kind not in ('percent', 'fixed') then raise exception 'Choose a percentage or a fixed amount' using errcode = '22023'; end if;
  if p_kind = 'percent' and (p_value is null or p_value not between 1 and 99) then raise exception 'A percentage must be between 1 and 99' using errcode = '22023'; end if;
  if p_kind = 'fixed' and (p_value is null or p_value not between 100 and 500000000) then raise exception 'The amount must be between Rs 1 and Rs 5,000,000' using errcode = '22023'; end if;
  if p_valid_until is not null and p_valid_until < public.local_today() then raise exception 'The end date has already passed' using errcode = '22023'; end if;
  if p_max is not null and p_max not between 1 and 100000 then raise exception 'The number of uses must be between 1 and 100,000' using errcode = '22023'; end if;
  if p_course is not null and not exists (select 1 from public.courses where id = p_course and academy_id = p_academy and deleted_at is null) then
    raise exception 'That course does not belong to this academy' using errcode = '22023';
  end if;
  if (select count(*) from public.coupons where academy_id = p_academy) >= 200 then raise exception 'You can keep up to 200 codes. Delete ones you no longer need.' using errcode = '53400'; end if;
  if exists (select 1 from public.coupons where academy_id = p_academy and code = v_code) then raise exception 'You already have a code %', v_code using errcode = '23505'; end if;
  insert into public.coupons (academy_id, code, label, kind, value, course_id, valid_until, max_redemptions, created_by)
  values (p_academy, v_code, v_label, p_kind, p_value, p_course, p_valid_until, p_max, auth.uid()) returning id into v_id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'coupon.created', 'coupon', v_id::text, jsonb_build_object('code', v_code, 'kind', p_kind, 'value', p_value));
  return v_id;
end $$;

create function public.set_coupon_active(p_coupon uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.coupons%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into c from public.coupons where id = p_coupon for update;
  if not found or not (public.is_super_admin() or public.has_scope(c.academy_id, 'fees')) then raise exception 'That code was not found' using errcode = 'P0002'; end if;
  update public.coupons set active = coalesce(p_active, false) where id = p_coupon;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), c.academy_id, case when coalesce(p_active, false) then 'coupon.on' else 'coupon.off' end, 'coupon', p_coupon::text, jsonb_build_object('code', c.code));
end $$;

-- A code that nobody used can be deleted. One that has been used stays (turn it off), so the record of who got what is kept.
create function public.delete_coupon(p_coupon uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.coupons%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into c from public.coupons where id = p_coupon for update;
  if not found or not (public.is_super_admin() or public.has_scope(c.academy_id, 'fees')) then raise exception 'That code was not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.coupon_redemptions where coupon_id = p_coupon) then
    raise exception 'This code has been used, so it cannot be deleted. Turn it off instead.' using errcode = '55000';
  end if;
  delete from public.coupons where id = p_coupon;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), c.academy_id, 'coupon.deleted', 'coupon', p_coupon::text, jsonb_build_object('code', c.code));
end $$;

-- Every code of an academy with how it is doing. Newest first.
create function public.coupon_list(p_academy uuid)
returns table (id uuid, code text, label text, kind text, value integer, course_id uuid, course_title text, valid_until date, max_redemptions integer,
               active boolean, state text, used integer, given_paisa bigint, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select c.id, c.code, c.label, c.kind, c.value, c.course_id, k.title, c.valid_until, c.max_redemptions, c.active, public.coupon_state(c), public.coupon_used(c.id),
         coalesce((select sum(r.discount_paisa) from public.coupon_redemptions r where r.coupon_id = c.id and exists (
           select 1 from public.student_fees f where f.charge_id = r.charge_id and f.student_id = r.student_id and f.cancelled_at is null)), 0)::bigint,
         c.created_at
  from public.coupons c left join public.courses k on k.id = c.course_id
  where c.academy_id = p_academy
  order by c.created_at desc;
end $$;

-- Who used codes: the latest uses at an academy, with the student's name and what they saved.
create function public.coupon_uses(p_academy uuid, p_limit integer default 100)
returns table (id uuid, code text, label text, student_name text, charge_title text, fees_count integer, discount_paisa integer, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select r.id, c.code, c.label, coalesce(nullif(pr.full_name, ''), 'Student'),
         (select f.title from public.student_fees f where f.charge_id = r.charge_id and f.student_id = r.student_id order by f.installment_no limit 1),
         r.fees_count, r.discount_paisa, r.created_at
  from public.coupon_redemptions r
  join public.coupons c on c.id = r.coupon_id
  left join public.profiles pr on pr.id = r.student_id
  where r.academy_id = p_academy
  order by r.created_at desc
  limit greatest(1, least(coalesce(p_limit, 100), 500));
end $$;

-- --------------------------------------------------------------------------------------------------------------- student side
-- Does this academy have a code a student could use right now? The fees page only shows the "discount code" box when it does.
create function public.coupons_open(p_academy uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then return false; end if;
  if not public.is_academy_student(p_academy) then return false; end if;
  return exists (select 1 from public.coupons c where c.academy_id = p_academy and public.coupon_state(c) = 'active');
end $$;

-- A student applies a code to one of their fees. It is applied to every instalment of that charge together. Returns what it saved.
create function public.redeem_coupon(p_fee uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[[:space:]-]', '', 'g'));
  f public.student_fees%rowtype; c public.coupons%rowtype; r record;
  v_total integer; v_sum integer := 0; v_given integer := 0; v_disc integer; v_n integer := 0; v_left integer; v_cap integer;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into f from public.student_fees where id = p_fee and student_id = auth.uid();
  if not found then raise exception 'Fee not found' using errcode = 'P0002'; end if;
  if f.cancelled_at is not null then raise exception 'This fee was cancelled' using errcode = '55000'; end if;
  if not public.is_academy_student(f.academy_id) then raise exception 'Only students of this academy can use its codes' using errcode = '42501'; end if;
  if v_code !~ '^[A-Z0-9]{4,20}$' then raise exception 'That code is not valid or has expired' using errcode = 'P0002'; end if;

  select * into c from public.coupons where academy_id = f.academy_id and code = v_code for update;
  if not found or public.coupon_state(c) <> 'active' then raise exception 'That code is not valid or has expired' using errcode = 'P0002'; end if;
  if c.course_id is not null and f.course_id is distinct from c.course_id then raise exception 'That code is for a different course, so it does not apply to this fee' using errcode = '55000'; end if;
  if exists (select 1 from public.coupon_redemptions where coupon_id = c.id and student_id = auth.uid()) then raise exception 'You have already used this code' using errcode = '23505'; end if;
  if exists (select 1 from public.coupon_redemptions where student_id = auth.uid() and charge_id = f.charge_id) then raise exception 'A discount code has already been used on this fee' using errcode = '23505'; end if;

  -- Lock every instalment of the charge, and refuse if any has a discount or a payment: ask the academy to adjust it instead.
  perform 1 from public.student_fees x where x.charge_id = f.charge_id and x.student_id = auth.uid() for update;
  if exists (select 1 from public.student_fees x where x.charge_id = f.charge_id and x.student_id = auth.uid() and x.cancelled_at is null and x.discount_paisa > 0) then
    raise exception 'This fee already has a discount' using errcode = '55000';
  end if;
  if exists (select 1 from public.fee_payments p join public.student_fees x on x.id = p.fee_id
             where x.charge_id = f.charge_id and x.student_id = auth.uid() and x.cancelled_at is null and p.status in ('pending', 'approved')) then
    raise exception 'A payment has already been sent on this fee, so a code cannot be added now. Ask your academy.' using errcode = '55000';
  end if;

  select coalesce(sum(x.amount_paisa), 0) into v_total from public.student_fees x where x.charge_id = f.charge_id and x.student_id = auth.uid() and x.cancelled_at is null;
  select count(*) into v_left from public.student_fees x where x.charge_id = f.charge_id and x.student_id = auth.uid() and x.cancelled_at is null;
  if v_left = 0 or v_total < 200 then raise exception 'This fee is too small to take a discount' using errcode = '55000'; end if;

  for r in select x.id, x.amount_paisa from public.student_fees x
           where x.charge_id = f.charge_id and x.student_id = auth.uid() and x.cancelled_at is null order by x.installment_no loop
    v_n := v_n + 1;
    v_cap := r.amount_paisa - 100;                                   -- at least Rs 1 stays on every instalment
    if c.kind = 'percent' then
      v_disc := round(r.amount_paisa::numeric * c.value / 100)::integer;
    elsif v_n < v_left then
      v_disc := round(c.value::numeric * r.amount_paisa / v_total)::integer;   -- a fixed amount is shared out in proportion; the last takes the rest
      v_sum := v_sum + v_disc;
    else
      v_disc := c.value - v_sum;
    end if;
    v_disc := greatest(least(v_disc, v_cap), 0);
    if v_disc > 0 then
      update public.student_fees set discount_paisa = v_disc, discount_note = left('Code ' || c.code || ': ' || c.label, 140) where id = r.id;
      v_given := v_given + v_disc;
    end if;
  end loop;
  if v_given <= 0 then raise exception 'This fee is too small to take a discount' using errcode = '55000'; end if;

  insert into public.coupon_redemptions (coupon_id, academy_id, student_id, charge_id, fees_count, discount_paisa)
  values (c.id, f.academy_id, auth.uid(), f.charge_id, v_left, v_given);
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), f.academy_id, 'coupon.redeemed', 'coupon', c.id::text, jsonb_build_object('code', c.code, 'charge_id', f.charge_id, 'discount_paisa', v_given));
  return jsonb_build_object('discount_paisa', v_given, 'code', c.code, 'label', c.label);
end $$;

revoke all on function public.create_coupon(uuid, text, text, text, integer, uuid, date, integer), public.set_coupon_active(uuid, boolean), public.delete_coupon(uuid),
  public.coupon_list(uuid), public.coupon_uses(uuid, integer), public.coupons_open(uuid), public.redeem_coupon(uuid, text) from public, anon;
grant execute on function public.create_coupon(uuid, text, text, text, integer, uuid, date, integer), public.set_coupon_active(uuid, boolean), public.delete_coupon(uuid),
  public.coupon_list(uuid), public.coupon_uses(uuid, integer), public.coupons_open(uuid), public.redeem_coupon(uuid, text) to authenticated;
