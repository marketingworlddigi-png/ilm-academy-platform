-- Migration 51 for the Ilm Academy Platform: fees in every student's own currency. Run once in the Supabase SQL editor
-- Run it only after migrations 1 to 50 are applied. Nothing is deleted. It adds a currency and an exchange rate to every fee, a small table of
-- exchange rates for each academy, and changes the fee, payment, discount-code, message and insight functions to use them. Fees you already
-- have are marked as rupees at 280 to the dollar so the dollar totals stay close; their own amounts do not change.
-- The editor runs the whole paste as one request, so a failure should leave nothing half-applied. Until it is run, the app keeps working
-- as before: the fee screens just keep showing rupees.

-- ===== 20261221000051_multi_currency_fees.sql =====
-- Migration 51: fees in every student's own currency.
--
-- The academy sets one price in US dollars. When it charges a student, the price is converted into the currency of the student's own
-- country (pounds for the UK, Canadian dollars for Canada, and so on) at the exchange rate in force that day. The rate is written on
-- the fee, so the fee never changes afterwards even if the rate moves; payments are taken in the same currency as the fee.
--
-- Rules this migration keeps:
--   * Prices and discounts typed by the academy are in US cents (1/100 of a dollar). A fee row holds its own amount in the minor unit of
--     its own currency (pence, cents, paisa...). The columns keep their old name "amount_paisa" so nothing else has to be renamed.
--   * Each academy keeps its own table of exchange rates. The app fills it from a free public rates feed; the academy can also type a
--     rate by hand. A student whose currency has no rate yet cannot be charged: the academy is told which rate to set first.
--   * A student with no country on file, or a country not listed here, is billed in US dollars.
--   * Totals across students (billed, collected, overdue) are shown in US dollars: each fee is converted back with its own locked rate.
--   * Fees made before this migration were in rupees. They are marked PKR with a rate of 280 to the dollar so the dollar totals are
--     close; their own amounts are not changed.
--   * Platform plan billing (academy_invoices) is separate and stays in rupees.

-- --------------------------------------------------------------------------------------------------------------- the fee row
alter table public.student_fees add column currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$');
alter table public.student_fees add column rate numeric(18, 6) not null default 1 check (rate > 0);
update public.student_fees set currency = 'PKR', rate = 280;

-- The old ceiling (Rs 5,000,000) is too low for some currencies once a dollar price is converted. Drop whichever check mentions it.
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.student_fees'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%500000000%' loop
    execute format('alter table public.student_fees drop constraint %I', c.conname);
  end loop;
  for c in select conname from pg_constraint
           where conrelid = 'public.fee_payments'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%jazzcash%' loop
    execute format('alter table public.fee_payments drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.student_fees add constraint student_fees_amount_paisa_check check (amount_paisa between 100 and 2000000000);
alter table public.fee_payments add constraint fee_payments_method_check
  check (method in ('cash', 'bank_transfer', 'jazzcash', 'easypaisa', 'card', 'paypal', 'wise', 'zelle', 'interac', 'other'));

-- ----------------------------------------------------------------------------------------------------------------- the rates
create table public.academy_fee_rates (
  academy_id uuid not null references public.academies (id) on delete cascade,
  currency text not null check (currency ~ '^[A-Z]{3}$' and currency <> 'USD'),
  per_usd numeric(18, 6) not null check (per_usd between 0.001 and 100000),   -- how many units of this currency one US dollar buys
  source text not null default 'manual' check (source in ('live', 'manual')),
  updated_at timestamptz not null default now(),
  primary key (academy_id, currency)
);
alter table public.academy_fee_rates enable row level security;
create policy academy_fee_rates_read on public.academy_fee_rates for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'fees'));
revoke all on public.academy_fee_rates from anon, authenticated;
grant select on public.academy_fee_rates to authenticated;

-- ---------------------------------------------------------------------------------------------------------------- helpers
-- The currencies an academy can bill in. All have two decimal places, so a minor unit is always 1/100.
create function public.fee_currencies() returns text[] language sql immutable set search_path = '' as $$
  select array['USD', 'GBP', 'CAD', 'EUR', 'AUD', 'NZD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'AED', 'SAR', 'QAR', 'PKR', 'INR', 'BDT', 'MYR', 'SGD', 'ZAR', 'TRY', 'EGP', 'NGN'];
$$;

-- The currency of a student's country. A missing or unlisted country is billed in US dollars.
create function public.currency_for_country(p_country text) returns text language sql immutable set search_path = '' as $$
  select case upper(coalesce(p_country, ''))
    when 'US' then 'USD'
    when 'GB' then 'GBP'
    when 'CA' then 'CAD'
    when 'AU' then 'AUD'
    when 'NZ' then 'NZD'
    when 'CH' then 'CHF'
    when 'SE' then 'SEK'
    when 'NO' then 'NOK'
    when 'DK' then 'DKK'
    when 'PL' then 'PLN'
    when 'CZ' then 'CZK'
    when 'AT' then 'EUR'
    when 'BE' then 'EUR'
    when 'CY' then 'EUR'
    when 'DE' then 'EUR'
    when 'EE' then 'EUR'
    when 'ES' then 'EUR'
    when 'FI' then 'EUR'
    when 'FR' then 'EUR'
    when 'GR' then 'EUR'
    when 'HR' then 'EUR'
    when 'IE' then 'EUR'
    when 'IT' then 'EUR'
    when 'LT' then 'EUR'
    when 'LU' then 'EUR'
    when 'LV' then 'EUR'
    when 'MT' then 'EUR'
    when 'NL' then 'EUR'
    when 'PT' then 'EUR'
    when 'SI' then 'EUR'
    when 'SK' then 'EUR'
    when 'AE' then 'AED'
    when 'SA' then 'SAR'
    when 'QA' then 'QAR'
    when 'PK' then 'PKR'
    when 'IN' then 'INR'
    when 'BD' then 'BDT'
    when 'MY' then 'MYR'
    when 'SG' then 'SGD'
    when 'ZA' then 'ZAR'
    when 'TR' then 'TRY'
    when 'EG' then 'EGP'
    when 'NG' then 'NGN'
    else 'USD' end;
$$;

-- An amount in minor units as text for the English fallback messages: $1,500 or $1,500.50, GBP 1,500, Rs 1,500.
create function public.fmt_money(p_minor bigint, p_currency text) returns text language sql immutable set search_path = '' as $$
  select case coalesce(p_currency, 'USD')
           when 'USD' then '$' when 'GBP' then chr(163) when 'EUR' then chr(8364) when 'CAD' then 'CA$' when 'AUD' then 'A$' when 'NZD' then 'NZ$' when 'PKR' then 'Rs '
           else coalesce(p_currency, 'USD') || ' ' end
         || case when p_minor % 100 = 0 then to_char(p_minor / 100, 'FM999,999,999,990') else to_char(p_minor / 100.0, 'FM999,999,999,990.00') end;
$$;
revoke all on function public.fee_currencies(), public.currency_for_country(text) from public, anon;
grant execute on function public.fee_currencies(), public.currency_for_country(text) to authenticated;
revoke all on function public.fmt_money(bigint, text) from public, anon;
grant execute on function public.fmt_money(bigint, text) to authenticated;

-- ----------------------------------------------------------------------------------------------------------- rate functions
-- The academy's rates (fee staff only).
create function public.fee_rates(p_academy uuid)
returns table (currency text, per_usd numeric, source text, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query select r.currency, r.per_usd, r.source, r.updated_at from public.academy_fee_rates r where r.academy_id = p_academy order by r.currency;
end $$;

-- Save one or more rates: {"GBP": 0.79, "CAD": 1.36}. p_source is 'live' when the app fetched them, 'manual' when a person typed them.
create function public.save_fee_rates(p_academy uuid, p_rates jsonb, p_source text default 'manual') returns integer
language plpgsql security definer set search_path = '' as $$
declare k text; v numeric; v_n integer := 0;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_source is null or p_source not in ('live', 'manual') then raise exception 'Unknown rate source' using errcode = '22023'; end if;
  if p_rates is null or jsonb_typeof(p_rates) <> 'object' then raise exception 'Send the rates as a list of currency and rate' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p_rates) loop
    if upper(k) = 'USD' then continue; end if;
    if not (upper(k) = any (public.fee_currencies())) then raise exception '% is not a currency this academy can bill in', k using errcode = '22023'; end if;
    if jsonb_typeof(p_rates -> k) <> 'number' then raise exception 'The rate for % must be a number', upper(k) using errcode = '22023'; end if;
    v := (p_rates ->> k)::numeric;
    if v < 0.001 or v > 100000 then raise exception 'The rate for % is not believable. Check it.', upper(k) using errcode = '22023'; end if;
    insert into public.academy_fee_rates (academy_id, currency, per_usd, source, updated_at) values (p_academy, upper(k), round(v, 6), p_source, now())
    on conflict (academy_id, currency) do update set per_usd = excluded.per_usd, source = excluded.source, updated_at = now();
    v_n := v_n + 1;
  end loop;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'fee_rates.saved', 'academy', p_academy::text, jsonb_build_object('count', v_n, 'source', p_source));
  return v_n;
end $$;
revoke execute on function public.fee_rates(uuid), public.save_fee_rates(uuid, jsonb, text) from public, anon;
grant execute on function public.fee_rates(uuid), public.save_fee_rates(uuid, jsonb, text) to authenticated;

-- ------------------------------------------------------------------------------------------------------- internal: fee rows
-- Every fee with what has been paid, what is waiting for approval, what is left, its state and its currency. No permission check.
drop function public.fee_rows(uuid, uuid);
create function public.fee_rows(p_academy uuid, p_student uuid default null)
returns table (fee_id uuid, charge_id uuid, student_id uuid, batch_id uuid, title text, installment_no integer, installment_of integer,
               amount_paisa integer, discount_paisa integer, net_paisa integer, paid_paisa bigint, pending_paisa bigint, balance_paisa bigint,
               due_on date, state text, note text, discount_note text, created_at timestamptz, currency text, rate numeric)
language sql stable security definer set search_path = '' as $$
  select f.id, f.charge_id, f.student_id, f.batch_id, f.title, f.installment_no, f.installment_of, f.amount_paisa, f.discount_paisa,
         f.amount_paisa - f.discount_paisa, coalesce(x.paid, 0)::bigint, coalesce(x.pending, 0)::bigint,
         greatest(f.amount_paisa - f.discount_paisa - coalesce(x.paid, 0), 0)::bigint, f.due_on,
         case when f.cancelled_at is not null then 'cancelled'
              when f.amount_paisa - f.discount_paisa - coalesce(x.paid, 0) <= 0 then 'paid'
              when f.due_on < public.local_today() then 'overdue' else 'due' end,
         f.note, f.discount_note, f.created_at, f.currency, f.rate
  from public.student_fees f
  left join lateral (
    select sum(p.amount_paisa) filter (where p.status = 'approved') as paid, sum(p.amount_paisa) filter (where p.status = 'pending') as pending
    from public.fee_payments p where p.fee_id = f.id
  ) x on true
  where f.academy_id = p_academy and (p_student is null or f.student_id = p_student);
$$;
revoke all on function public.fee_rows(uuid, uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------------------------------------------ internal: the plan
-- For a list of students: which currency each is billed in, the rate, and the price converted into that currency. A rate of 0 means
-- "no rate set yet". total/discount are in the student's minor units; base is one instalment (the last one also takes the remainder).
create function public.fee_plan(p_academy uuid, p_students uuid[], p_mode text, p_amount integer, p_discount integer, p_n integer)
returns table (student_id uuid, currency text, rate numeric, total bigint, discount bigint, base bigint, disc_base bigint)
language sql stable security definer set search_path = '' as $$
  select x.student_id, x.cur, x.rate, x.nt, x.nd, x.nt / p_n,
         greatest(least(coalesce(round((x.nt / p_n)::numeric * x.nd / nullif(x.nt, 0)), 0)::bigint, x.nt / p_n - 1), 0)
  from (
    select s.student_id, k.cur, k.rate, round(p_amount * k.rate)::bigint as nt, round(p_discount * k.rate)::bigint as nd
    from unnest(p_students) as s(student_id)
    left join public.profiles pr on pr.id = s.student_id
    cross join lateral (
      select c.cur, case when c.cur = 'USD' then 1::numeric else coalesce(r.per_usd, 0) end as rate
      from (select case when p_mode = 'usd' then 'USD' else public.currency_for_country(pr.country) end as cur) c
      left join public.academy_fee_rates r on r.academy_id = p_academy and r.currency = c.cur
    ) k
  ) x;
$$;
revoke all on function public.fee_plan(uuid, uuid[], text, integer, integer, integer) from public, anon, authenticated;

-- ----------------------------------------------------------------------------------------------------------------- charging
-- Charge students. The price (p_amount_paisa) and any discount are in US CENTS per student. With p_currency_mode 'local' each student is
-- billed in the currency of their own country at the academy's rate; with 'usd' everyone is billed in dollars. p_installments > 1
-- splits each student's fee into equal parts due p_every_months apart; any leftover goes on the last part. A discount is spread across
-- the parts in proportion.
drop function public.create_fees(uuid, text, integer, date, uuid[], uuid, uuid, integer, text, integer, integer, text);
create function public.create_fees(
  p_academy uuid, p_title text, p_amount_paisa integer, p_due_on date, p_students uuid[] default null, p_batch uuid default null, p_course uuid default null,
  p_discount_paisa integer default 0, p_discount_note text default null, p_installments integer default 1, p_every_months integer default 1, p_note text default null,
  p_currency_mode text default 'local'
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_title text := nullif(trim(coalesce(p_title, '')), ''); v_note text := nullif(trim(coalesce(p_note, '')), ''); v_dnote text := nullif(trim(coalesce(p_discount_note, '')), '');
  v_ids uuid[]; v_charge uuid := gen_random_uuid(); v_i integer; v_clash integer; v_mode text := coalesce(p_currency_mode, 'local');
  v_dates date[] := '{}'; v_discount integer := coalesce(p_discount_paisa, 0); v_n integer := coalesce(p_installments, 1); v_every integer := coalesce(p_every_months, 1);
  v_missing text[]; v_bad text; v_by jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v_title is null or char_length(v_title) not between 2 and 140 then raise exception 'Give the fee a name of 2 to 140 characters' using errcode = '22023'; end if;
  if v_mode not in ('local', 'usd') then raise exception 'Choose whether to bill in each student''s own currency or in US dollars' using errcode = '22023'; end if;
  if p_amount_paisa is null or p_amount_paisa not between 100 and 1000000 then raise exception 'The price must be between $1 and $10,000' using errcode = '22023'; end if;
  if v_discount < 0 or v_discount >= p_amount_paisa then raise exception 'The discount must be less than the fee' using errcode = '22023'; end if;
  if v_n not between 1 and 24 then raise exception 'Choose 1 to 24 instalments' using errcode = '22023'; end if;
  if v_every not between 1 and 12 then raise exception 'Instalments can be 1 to 12 months apart' using errcode = '22023'; end if;
  if p_amount_paisa / v_n < 100 then raise exception 'Each instalment must be at least $1' using errcode = '22023'; end if;
  if p_due_on is null or p_due_on < public.local_today() - 365 or p_due_on > public.local_today() + 730 then raise exception 'Choose a due date within the next two years' using errcode = '22023'; end if;
  if v_note is not null and char_length(v_note) > 300 then raise exception 'Keep the note under 300 characters' using errcode = '22023'; end if;
  if v_dnote is not null and char_length(v_dnote) > 140 then raise exception 'Keep the discount reason under 140 characters' using errcode = '22023'; end if;
  if p_course is not null and not exists (select 1 from public.courses where id = p_course and academy_id = p_academy and deleted_at is null) then
    raise exception 'That course does not belong to this academy' using errcode = '22023';
  end if;
  if p_batch is not null and not exists (select 1 from public.academy_batches where id = p_batch and academy_id = p_academy) then
    raise exception 'That batch does not belong to this academy' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct x), '{}') into v_ids from (
    select unnest(coalesce(p_students, '{}')) as x
    union select bs.student_id from public.batch_students bs where bs.batch_id = p_batch and bs.status = 'active'
  ) s;
  if cardinality(v_ids) = 0 then raise exception 'Choose at least one student or a batch' using errcode = '22023'; end if;
  if cardinality(v_ids) > 500 then raise exception 'Charge up to 500 students at a time' using errcode = '22023'; end if;
  if exists (select 1 from unnest(v_ids) x where not exists (
       select 1 from public.memberships m where m.academy_id = p_academy and m.user_id = x and m.role = 'student' and m.status = 'active')) then
    raise exception 'Only active students of this academy can be charged' using errcode = '22023';
  end if;

  -- Every currency in play needs an exchange rate, and the price must still make sense once converted.
  select array_agg(distinct p.currency order by p.currency) into v_missing from public.fee_plan(p_academy, v_ids, v_mode, p_amount_paisa, v_discount, v_n) p where p.rate = 0;
  if v_missing is not null then
    raise exception 'Set the exchange rate for % first (Fees, then Settings, then Exchange rates)', array_to_string(v_missing, ', ') using errcode = '22023';
  end if;
  select p.currency into v_bad from public.fee_plan(p_academy, v_ids, v_mode, p_amount_paisa, v_discount, v_n) p where p.base < 100 order by p.currency limit 1;
  if v_bad is not null then
    raise exception 'In % each instalment would come to less than 1.00. Raise the price or use fewer instalments.', v_bad using errcode = '22023';
  end if;
  select p.currency into v_bad from public.fee_plan(p_academy, v_ids, v_mode, p_amount_paisa, v_discount, v_n) p where p.total > 2000000000 order by p.currency limit 1;
  if v_bad is not null then
    raise exception 'The price is too large in %. Lower the price.', v_bad using errcode = '22023';
  end if;

  for v_i in 1..v_n loop v_dates := v_dates || (p_due_on + make_interval(months => (v_i - 1) * v_every))::date; end loop;
  select count(distinct f.student_id) into v_clash from public.student_fees f
    where f.academy_id = p_academy and f.student_id = any (v_ids) and lower(f.title) = lower(v_title) and f.cancelled_at is null and f.due_on = any (v_dates);
  if v_clash > 0 then
    raise exception '% of these students already have a fee called "%" due on the same date. Change the name or the date.', v_clash, v_title using errcode = '23505';
  end if;

  for v_i in 1..v_n loop
    insert into public.student_fees (academy_id, charge_id, student_id, batch_id, course_id, title, installment_no, installment_of, amount_paisa, discount_paisa, discount_note, due_on, note, created_by, currency, rate)
    select p_academy, v_charge, q.student_id, p_batch, p_course, v_title, v_i, v_n, q.amt, q.disc, case when q.disc > 0 then v_dnote end, v_dates[v_i], v_note, auth.uid(), q.currency, q.rate
    from (
      select p.student_id, p.currency, p.rate,
             (p.base + case when v_i = v_n then p.total - p.base * v_n else 0 end)::integer as amt,
             (case when v_i < v_n then p.disc_base
                   else greatest(least(p.discount - p.disc_base * (v_n - 1), p.base + (p.total - p.base * v_n) - 1), 0) end)::integer as disc
      from public.fee_plan(p_academy, v_ids, v_mode, p_amount_paisa, v_discount, v_n) p
    ) q;
  end loop;

  select coalesce(jsonb_object_agg(t.currency, t.n), '{}'::jsonb) into v_by from (
    select p.currency, count(*) as n from public.fee_plan(p_academy, v_ids, v_mode, p_amount_paisa, v_discount, v_n) p group by p.currency) t;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'fees.charged', 'fee_charge', v_charge::text,
          jsonb_build_object('title', v_title, 'students', cardinality(v_ids), 'installments', v_n, 'usd_cents', p_amount_paisa, 'discount_usd_cents', v_discount, 'mode', v_mode, 'currencies', v_by));
  return jsonb_build_object('charge_id', v_charge, 'students', cardinality(v_ids), 'fees', cardinality(v_ids) * v_n, 'currencies', v_by);
end $$;

-- Change the name, due date, discount or note of one fee. The amount is fixed: cancel and charge again to change it.
-- The discount is in the fee's own currency (the minor unit of f.currency).
create or replace function public.update_fee(p_fee uuid, p_title text, p_due_on date, p_discount_paisa integer default 0, p_discount_note text default null, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.student_fees%rowtype; v_title text := nullif(trim(coalesce(p_title, '')), ''); v_disc integer := coalesce(p_discount_paisa, 0); v_paid bigint;
begin
  select * into f from public.student_fees where id = p_fee for update;
  if not found or not (public.is_super_admin() or public.has_scope(f.academy_id, 'fees')) then raise exception 'Fee not found' using errcode = 'P0002'; end if;
  if f.cancelled_at is not null then raise exception 'This fee was cancelled' using errcode = '55000'; end if;
  if v_title is null or char_length(v_title) not between 2 and 140 then raise exception 'Give the fee a name of 2 to 140 characters' using errcode = '22023'; end if;
  if p_due_on is null then raise exception 'Choose a due date' using errcode = '22023'; end if;
  if v_disc < 0 or v_disc >= f.amount_paisa then raise exception 'The discount must be less than the fee' using errcode = '22023'; end if;
  select coalesce(sum(amount_paisa), 0) into v_paid from public.fee_payments where fee_id = p_fee and status = 'approved';
  if f.amount_paisa - v_disc < v_paid then raise exception '% has already been paid on this fee, so the discount cannot be that large', public.fmt_money(v_paid, f.currency) using errcode = '22023'; end if;
  if exists (select 1 from public.student_fees x where x.academy_id = f.academy_id and x.student_id = f.student_id and lower(x.title) = lower(v_title) and x.due_on = p_due_on
             and x.installment_no = f.installment_no and x.cancelled_at is null and x.id <> p_fee) then
    raise exception 'This student already has a fee with that name and due date' using errcode = '23505';
  end if;
  update public.student_fees set title = v_title, due_on = p_due_on, discount_paisa = v_disc, discount_note = case when v_disc > 0 then nullif(trim(coalesce(p_discount_note, '')), '') end,
    note = nullif(trim(coalesce(p_note, '')), '') where id = p_fee;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), f.academy_id, 'fee.updated', 'fee', p_fee::text, jsonb_build_object('due_on', p_due_on, 'discount_paisa', v_disc, 'currency', f.currency));
end $$;

-- ---------------------------------------------------------------------------------------------------------------- payments
-- The academy records money it received, in the fee's own currency. Approved straight away with a receipt number.
create or replace function public.record_fee_payment(p_fee uuid, p_amount_paisa integer, p_method text, p_reference text default null, p_paid_on date default null, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare f public.student_fees%rowtype; v_paid bigint; v_ref text := nullif(trim(coalesce(p_reference, '')), ''); v_on date := coalesce(p_paid_on, public.local_today()); v_id uuid; v_receipt text;
begin
  select * into f from public.student_fees where id = p_fee for update;
  if not found or not (public.is_super_admin() or public.has_scope(f.academy_id, 'fees')) then raise exception 'Fee not found' using errcode = 'P0002'; end if;
  if f.cancelled_at is not null then raise exception 'This fee was cancelled' using errcode = '55000'; end if;
  if p_method not in ('cash', 'bank_transfer', 'jazzcash', 'easypaisa', 'card', 'paypal', 'wise', 'zelle', 'interac', 'other') then raise exception 'Choose how it was paid' using errcode = '22023'; end if;
  if p_amount_paisa is null or p_amount_paisa < 100 then raise exception 'Enter the amount received (at least %)', public.fmt_money(100, f.currency) using errcode = '22023'; end if;
  if v_ref is not null and char_length(v_ref) not between 3 and 64 then raise exception 'The reference is 3 to 64 characters' using errcode = '22023'; end if;
  if v_on > public.local_today() then raise exception 'The payment date cannot be in the future' using errcode = '22023'; end if;
  if v_on < public.local_today() - 730 then raise exception 'That payment date is too far back' using errcode = '22023'; end if;
  select coalesce(sum(amount_paisa), 0) into v_paid from public.fee_payments where fee_id = p_fee and status = 'approved';
  if p_amount_paisa > f.amount_paisa - f.discount_paisa - v_paid then
    raise exception 'Only % is still owed on this fee', public.fmt_money(f.amount_paisa - f.discount_paisa - v_paid, f.currency) using errcode = '22023';
  end if;
  if v_ref is not null and exists (select 1 from public.fee_payments where academy_id = f.academy_id and lower(reference) = lower(v_ref) and status in ('pending', 'approved')) then
    raise exception 'That reference has already been recorded' using errcode = '23505';
  end if;
  v_receipt := public.allocate_receipt(f.academy_id);
  insert into public.fee_payments (academy_id, fee_id, student_id, amount_paisa, method, reference, paid_on, status, source, note, receipt_no, decided_by, decided_at, recorded_by)
  values (f.academy_id, p_fee, f.student_id, p_amount_paisa, p_method, v_ref, v_on, 'approved', 'academy', nullif(trim(coalesce(p_note, '')), ''), v_receipt, auth.uid(), now(), auth.uid())
  returning id into v_id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), f.academy_id, 'fee_payment.recorded', 'fee_payment', v_id::text, jsonb_build_object('amount_paisa', p_amount_paisa, 'currency', f.currency, 'method', p_method, 'receipt', v_receipt));
  return v_id;
end $$;

-- A student says they paid and attaches the transfer screenshot or receipt. It waits for the academy to approve.
create or replace function public.submit_fee_payment(p_fee uuid, p_amount_paisa integer, p_method text, p_reference text, p_proof_path text, p_paid_on date default null, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare f public.student_fees%rowtype; v_paid bigint; v_pending bigint; v_ref text := nullif(trim(coalesce(p_reference, '')), ''); v_on date := coalesce(p_paid_on, public.local_today()); v_id uuid; v_prefix text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into f from public.student_fees where id = p_fee for update;
  if not found or f.student_id <> auth.uid() then raise exception 'Fee not found' using errcode = 'P0002'; end if;
  if f.cancelled_at is not null then raise exception 'This fee was cancelled' using errcode = '55000'; end if;
  if not public.is_academy_student(f.academy_id) then raise exception 'Your account at this academy is not active' using errcode = '42501'; end if;
  if p_method not in ('bank_transfer', 'jazzcash', 'easypaisa', 'card', 'paypal', 'wise', 'zelle', 'interac', 'other') then raise exception 'Choose how you paid. Cash is recorded by the academy.' using errcode = '22023'; end if;
  if p_amount_paisa is null or p_amount_paisa < 100 then raise exception 'Enter the amount you paid (at least %)', public.fmt_money(100, f.currency) using errcode = '22023'; end if;
  if v_ref is null or char_length(v_ref) not between 4 and 64 then raise exception 'Enter the transaction ID shown on your receipt (4 to 64 characters)' using errcode = '22023'; end if;
  if v_on > public.local_today() then raise exception 'The payment date cannot be in the future' using errcode = '22023'; end if;
  if v_on < public.local_today() - 90 then raise exception 'Payments older than 90 days cannot be submitted. Contact the academy.' using errcode = '22023'; end if;
  v_prefix := f.academy_id::text || '/' || auth.uid()::text || '/';
  if p_proof_path is null or left(p_proof_path, char_length(v_prefix)) <> v_prefix or p_proof_path like '%..%'
     or not exists (select 1 from storage.objects where bucket_id = 'fee-proofs' and name = p_proof_path) then
    raise exception 'Upload a screenshot or photo of your payment receipt' using errcode = '22023';
  end if;
  select coalesce(sum(amount_paisa) filter (where status = 'approved'), 0), coalesce(sum(amount_paisa) filter (where status = 'pending'), 0)
    into v_paid, v_pending from public.fee_payments where fee_id = p_fee;
  if (select count(*) from public.fee_payments where fee_id = p_fee and status = 'pending') >= 3 then
    raise exception 'You already have payments waiting for approval on this fee' using errcode = '55000';
  end if;
  if p_amount_paisa > f.amount_paisa - f.discount_paisa - v_paid - v_pending then
    raise exception 'Only % is still owed on this fee', public.fmt_money(greatest(f.amount_paisa - f.discount_paisa - v_paid - v_pending, 0), f.currency) using errcode = '22023';
  end if;
  if exists (select 1 from public.fee_payments where academy_id = f.academy_id and lower(reference) = lower(v_ref) and status in ('pending', 'approved')) then
    raise exception 'That transaction ID has already been submitted' using errcode = '23505';
  end if;
  insert into public.fee_payments (academy_id, fee_id, student_id, amount_paisa, method, reference, paid_on, status, source, proof_path, note, recorded_by)
  values (f.academy_id, p_fee, auth.uid(), p_amount_paisa, p_method, v_ref, v_on, 'pending', 'student', p_proof_path, nullif(trim(coalesce(p_note, '')), ''), auth.uid())
  returning id into v_id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), f.academy_id, 'fee_payment.submitted', 'fee_payment', v_id::text, jsonb_build_object('amount_paisa', p_amount_paisa, 'currency', f.currency, 'method', p_method));
  return v_id;
end $$;

-- Approve or reject a payment a student submitted.
create or replace function public.decide_fee_payment(p_payment uuid, p_approve boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.fee_payments%rowtype; f public.student_fees%rowtype; v_paid bigint; v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  select * into p from public.fee_payments where id = p_payment for update;
  if not found or not (public.is_super_admin() or public.has_scope(p.academy_id, 'fees')) then raise exception 'Payment not found' using errcode = 'P0002'; end if;
  if p.status <> 'pending' then raise exception 'This payment has already been decided' using errcode = '55000'; end if;
  if v_reason is not null and char_length(v_reason) > 300 then raise exception 'Keep the reason under 300 characters' using errcode = '22023'; end if;
  select * into f from public.student_fees where id = p.fee_id for update;
  if p_approve is null then raise exception 'Choose approve or reject' using errcode = '22023'; end if;
  if p_approve then
    if f.cancelled_at is not null then raise exception 'This fee was cancelled, so the payment cannot be approved' using errcode = '55000'; end if;
    select coalesce(sum(amount_paisa), 0) into v_paid from public.fee_payments where fee_id = p.fee_id and status = 'approved';
    if p.amount_paisa > f.amount_paisa - f.discount_paisa - v_paid then
      raise exception 'Only % is still owed on this fee, less than this payment', public.fmt_money(f.amount_paisa - f.discount_paisa - v_paid, f.currency) using errcode = '22023';
    end if;
    update public.fee_payments set status = 'approved', receipt_no = public.allocate_receipt(p.academy_id), decided_by = auth.uid(), decided_at = now(), reject_reason = null where id = p_payment;
  else
    if v_reason is null then raise exception 'Tell the student why the payment was rejected' using errcode = '22023'; end if;
    update public.fee_payments set status = 'rejected', decided_by = auth.uid(), decided_at = now(), reject_reason = v_reason where id = p_payment;
  end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p.academy_id, case when p_approve then 'fee_payment.approved' else 'fee_payment.rejected' end, 'fee_payment', p_payment::text, jsonb_build_object('amount_paisa', p.amount_paisa, 'currency', f.currency));
end $$;

-- ----------------------------------------------------------------------------------------------------------------- reading
-- The academy's ledger. Every row is in its own currency; the page shows each in its currency and the totals in US dollars.
drop function public.fee_ledger(uuid, text, uuid, uuid, uuid, date, date, integer, integer);
create function public.fee_ledger(
  p_academy uuid, p_state text default null, p_student uuid default null, p_batch uuid default null, p_charge uuid default null,
  p_from date default null, p_to date default null, p_limit integer default 200, p_offset integer default 0
) returns table (fee_id uuid, charge_id uuid, student_id uuid, student_name text, batch_id uuid, batch_name text, title text, installment_no integer, installment_of integer,
                 amount_paisa integer, discount_paisa integer, net_paisa integer, paid_paisa bigint, pending_paisa bigint, balance_paisa bigint,
                 due_on date, state text, note text, discount_note text, created_at timestamptz, total_rows bigint, currency text, rate numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_state is not null and p_state not in ('due', 'overdue', 'open', 'paid', 'cancelled') then raise exception 'Unknown fee state' using errcode = '22023'; end if;
  return query
  select r.fee_id, r.charge_id, r.student_id, coalesce(nullif(pr.full_name, ''), 'Student'), r.batch_id, b.name, r.title, r.installment_no, r.installment_of,
         r.amount_paisa, r.discount_paisa, r.net_paisa, r.paid_paisa, r.pending_paisa, r.balance_paisa, r.due_on, r.state, r.note, r.discount_note, r.created_at,
         count(*) over (), r.currency, r.rate
  from public.fee_rows(p_academy, p_student) r
  left join public.profiles pr on pr.id = r.student_id
  left join public.academy_batches b on b.id = r.batch_id
  where (p_state is null or r.state = p_state or (p_state = 'open' and r.state in ('due', 'overdue')))
    and (p_batch is null or r.batch_id = p_batch) and (p_charge is null or r.charge_id = p_charge)
    and (p_from is null or r.due_on >= p_from) and (p_to is null or r.due_on <= p_to)
  order by (r.state = 'overdue') desc, r.due_on, lower(coalesce(nullif(pr.full_name, ''), 'Student')), r.installment_no
  limit greatest(1, least(coalesce(p_limit, 200), 5000)) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- A student's own fees in one academy.
drop function public.my_fees(uuid);
create function public.my_fees(p_academy uuid)
returns table (fee_id uuid, title text, installment_no integer, installment_of integer, amount_paisa integer, discount_paisa integer, net_paisa integer,
               paid_paisa bigint, pending_paisa bigint, balance_paisa bigint, due_on date, state text, note text, currency text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return query
  select r.fee_id, r.title, r.installment_no, r.installment_of, r.amount_paisa, r.discount_paisa, r.net_paisa, r.paid_paisa, r.pending_paisa, r.balance_paisa, r.due_on, r.state, r.note, r.currency
  from public.fee_rows(p_academy, auth.uid()) r
  where r.state <> 'cancelled'
  order by (r.state = 'paid'), r.due_on, r.installment_no;
end $$;

-- Payments for the academy: the approval queue (p_status 'pending') or the receipts book (approved, voided, or null for all).
drop function public.fee_payment_list(uuid, text, date, date, integer, integer);
create function public.fee_payment_list(
  p_academy uuid, p_status text default null, p_from date default null, p_to date default null, p_limit integer default 200, p_offset integer default 0
) returns table (payment_id uuid, fee_id uuid, student_id uuid, student_name text, fee_title text, installment_no integer, installment_of integer, amount_paisa integer,
                 method text, reference text, paid_on date, status text, source text, proof_path text, note text, receipt_no text, reject_reason text,
                 decided_at timestamptz, created_at timestamptz, total_rows bigint, currency text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('pending', 'approved', 'rejected', 'voided') then raise exception 'Unknown payment status' using errcode = '22023'; end if;
  return query
  select x.id, x.fee_id, x.student_id, coalesce(nullif(pr.full_name, ''), 'Student'), f.title, f.installment_no, f.installment_of, x.amount_paisa, x.method, x.reference,
         x.paid_on, x.status, x.source, x.proof_path, x.note, x.receipt_no, x.reject_reason, x.decided_at, x.created_at, count(*) over (), f.currency
  from public.fee_payments x
  join public.student_fees f on f.id = x.fee_id
  left join public.profiles pr on pr.id = x.student_id
  where x.academy_id = p_academy and (p_status is null or x.status = p_status)
    and (p_from is null or x.paid_on >= p_from) and (p_to is null or x.paid_on <= p_to)
  order by case when x.status = 'pending' then 0 else 1 end, case when x.status = 'pending' then x.created_at end asc, x.paid_on desc, x.created_at desc
  limit greatest(1, least(coalesce(p_limit, 200), 5000)) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- The headline numbers, all in US CENTS (each fee is converted back with the rate it was charged at).
create or replace function public.fee_summary(p_academy uuid, p_from date default null, p_to date default null)
returns table (billed_paisa bigint, collected_paisa bigint, outstanding_paisa bigint, overdue_paisa bigint, overdue_students integer, pending_count integer, pending_paisa bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select
    coalesce((select sum(round(r.net_paisa / r.rate)) from public.fee_rows(p_academy) r where r.state <> 'cancelled' and (p_from is null or r.due_on >= p_from) and (p_to is null or r.due_on <= p_to)), 0)::bigint,
    coalesce((select sum(round(x.amount_paisa / f.rate)) from public.fee_payments x join public.student_fees f on f.id = x.fee_id
              where x.academy_id = p_academy and x.status = 'approved' and (p_from is null or x.paid_on >= p_from) and (p_to is null or x.paid_on <= p_to)), 0)::bigint,
    coalesce((select sum(round(r.balance_paisa / r.rate)) from public.fee_rows(p_academy) r where r.state in ('due', 'overdue')), 0)::bigint,
    coalesce((select sum(round(r.balance_paisa / r.rate)) from public.fee_rows(p_academy) r where r.state = 'overdue'), 0)::bigint,
    (select count(distinct r.student_id)::integer from public.fee_rows(p_academy) r where r.state = 'overdue'),
    (select count(*)::integer from public.fee_payments x where x.academy_id = p_academy and x.status = 'pending'),
    coalesce((select sum(round(x.amount_paisa / f.rate)) from public.fee_payments x join public.student_fees f on f.id = x.fee_id where x.academy_id = p_academy and x.status = 'pending'), 0)::bigint;
end $$;

-- Month by month in US CENTS: what fell due and what was collected, for the last p_months months including this one.
create or replace function public.fee_monthly(p_academy uuid, p_months integer default 12)
returns table (month date, billed_paisa bigint, collected_paisa bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_months integer := greatest(1, least(coalesce(p_months, 12), 36));
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select m::date,
         coalesce((select sum(round(r.net_paisa / r.rate)) from public.fee_rows(p_academy) r where r.state <> 'cancelled' and date_trunc('month', r.due_on) = m), 0)::bigint,
         coalesce((select sum(round(x.amount_paisa / f.rate)) from public.fee_payments x join public.student_fees f on f.id = x.fee_id
                   where x.academy_id = p_academy and x.status = 'approved' and date_trunc('month', x.paid_on) = m), 0)::bigint
  from generate_series(date_trunc('month', public.local_today()::timestamp) - make_interval(months => v_months - 1), date_trunc('month', public.local_today()::timestamp), interval '1 month') m
  order by m;
end $$;

-- Everything a printed receipt needs. The student sees their own; fee staff see the academy's. Amounts are in the fee's currency.
create or replace function public.get_receipt(p_payment uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.fee_payments%rowtype; f public.student_fees%rowtype; a public.academies%rowtype; s public.fee_settings%rowtype; v_paid bigint; v_student text; v_by text;
begin
  select * into p from public.fee_payments where id = p_payment;
  if not found or not (p.student_id = auth.uid() or public.is_super_admin() or public.has_scope(p.academy_id, 'fees')) then raise exception 'Receipt not found' using errcode = 'P0002'; end if;
  if p.status not in ('approved', 'voided') then raise exception 'There is no receipt until the academy approves the payment' using errcode = '55000'; end if;
  select * into f from public.student_fees where id = p.fee_id;
  select * into a from public.academies where id = p.academy_id;
  select * into s from public.fee_settings where academy_id = p.academy_id;
  select coalesce(sum(amount_paisa), 0) into v_paid from public.fee_payments where fee_id = p.fee_id and status = 'approved';
  select full_name into v_student from public.profiles where id = p.student_id;
  select full_name into v_by from public.profiles where id = p.decided_by;
  return jsonb_build_object(
    'receipt_no', p.receipt_no, 'status', p.status, 'void_reason', case when p.status = 'voided' then p.reject_reason end,
    'amount_paisa', p.amount_paisa, 'currency', f.currency, 'method', p.method, 'reference', p.reference, 'paid_on', p.paid_on, 'issued_at', p.decided_at,
    'student_name', coalesce(nullif(v_student, ''), 'Student'), 'received_by', nullif(v_by, ''),
    'fee_title', f.title, 'installment_no', f.installment_no, 'installment_of', f.installment_of,
    'fee_net_paisa', f.amount_paisa - f.discount_paisa, 'fee_paid_paisa', v_paid, 'fee_balance_paisa', greatest(f.amount_paisa - f.discount_paisa - v_paid, 0),
    'academy_name', a.name, 'academy_slug', a.slug, 'footer', s.receipt_footer);
end $$;

revoke execute on function
  public.create_fees(uuid, text, integer, date, uuid[], uuid, uuid, integer, text, integer, integer, text, text),
  public.fee_ledger(uuid, text, uuid, uuid, uuid, date, date, integer, integer), public.my_fees(uuid), public.fee_payment_list(uuid, text, date, date, integer, integer)
from public, anon;
grant execute on function
  public.create_fees(uuid, text, integer, date, uuid[], uuid, uuid, integer, text, integer, integer, text, text),
  public.fee_ledger(uuid, text, uuid, uuid, uuid, date, date, integer, integer), public.my_fees(uuid), public.fee_payment_list(uuid, text, date, date, integer, integer)
to authenticated;

-- ------------------------------------------------------------------------------------------------------------- parent's view
drop function public.parent_child_fees(uuid);
create function public.parent_child_fees(p_link uuid)
returns table (fee_id uuid, title text, installment_no integer, installment_of integer, amount_paisa integer, discount_paisa integer, net_paisa integer,
               paid_paisa bigint, pending_paisa bigint, balance_paisa bigint, due_on date, state text, note text, currency text)
language plpgsql stable security definer set search_path = '' as $$
declare v_academy uuid; v_student uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select x.academy_id, x.student_id into v_academy, v_student from public.parent_link_access(p_link) x;
  if v_academy is null then return; end if;
  return query
  select r.fee_id, r.title, r.installment_no, r.installment_of, r.amount_paisa, r.discount_paisa, r.net_paisa, r.paid_paisa, r.pending_paisa, r.balance_paisa, r.due_on, r.state, r.note, r.currency
  from public.fee_rows(v_academy, v_student) r
  where r.state <> 'cancelled'
  order by (r.state = 'paid'), r.due_on, r.installment_no;
end $$;
revoke execute on function public.parent_child_fees(uuid) from public, anon;
grant execute on function public.parent_child_fees(uuid) to authenticated;

-- -------------------------------------------------------------------------------------------------------- discount codes
-- A fixed code is now an amount in US CENTS (EID5 = $5 off); it is converted into the student's currency when they use it.
-- A percentage code is unchanged. Codes made before this change were in rupees; they are turned into dollars at 280 rupees to the dollar.
alter table public.coupon_redemptions add column currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$');
alter table public.coupon_redemptions add column rate numeric(18,6) not null default 1 check (rate > 0);
update public.coupon_redemptions set currency = 'PKR', rate = 280;

do $$
declare c record;
begin
  for c in select con.conname from pg_constraint con where con.conrelid = 'public.coupons'::regclass and con.contype = 'c' and pg_get_constraintdef(con.oid) ilike '%500000000%' loop
    execute format('alter table public.coupons drop constraint %I', c.conname);
  end loop;
end $$;
update public.coupons set value = least(1000000, greatest(100, round(value / 280.0)::integer)) where kind = 'fixed';
alter table public.coupons add constraint coupons_kind_value_check check ((kind = 'percent' and value between 1 and 99) or (kind = 'fixed' and value between 100 and 1000000));

create or replace function public.create_coupon(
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
  if p_kind = 'fixed' and (p_value is null or p_value not between 100 and 1000000) then raise exception 'The amount must be between $1 and $10,000' using errcode = '22023'; end if;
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

-- given_paisa is what the code has given away, in US CENTS (each use is converted back at the rate it was given at).
create or replace function public.coupon_list(p_academy uuid)
returns table (id uuid, code text, label text, kind text, value integer, course_id uuid, course_title text, valid_until date, max_redemptions integer,
               active boolean, state text, used integer, given_paisa bigint, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select c.id, c.code, c.label, c.kind, c.value, c.course_id, k.title, c.valid_until, c.max_redemptions, c.active, public.coupon_state(c), public.coupon_used(c.id),
         coalesce((select sum(round(r.discount_paisa / r.rate)) from public.coupon_redemptions r where r.coupon_id = c.id and exists (
           select 1 from public.student_fees f where f.charge_id = r.charge_id and f.student_id = r.student_id and f.cancelled_at is null)), 0)::bigint,
         c.created_at
  from public.coupons c left join public.courses k on k.id = c.course_id
  where c.academy_id = p_academy
  order by c.created_at desc;
end $$;

drop function public.coupon_uses(uuid, integer);
create function public.coupon_uses(p_academy uuid, p_limit integer default 100)
returns table (id uuid, code text, label text, student_name text, charge_title text, fees_count integer, discount_paisa integer, created_at timestamptz, currency text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select r.id, c.code, c.label, coalesce(nullif(pr.full_name, ''), 'Student'),
         (select f.title from public.student_fees f where f.charge_id = r.charge_id and f.student_id = r.student_id order by f.installment_no limit 1),
         r.fees_count, r.discount_paisa, r.created_at, r.currency
  from public.coupon_redemptions r
  join public.coupons c on c.id = r.coupon_id
  left join public.profiles pr on pr.id = r.student_id
  where r.academy_id = p_academy
  order by r.created_at desc
  limit greatest(1, least(coalesce(p_limit, 100), 500));
end $$;
revoke execute on function public.coupon_uses(uuid, integer) from public, anon;
grant execute on function public.coupon_uses(uuid, integer) to authenticated;

-- A student applies a code to one of their fees. A fixed code is turned into the fee's own currency at the rate the fee was charged at.
create or replace function public.redeem_coupon(p_fee uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[[:space:]-]', '', 'g'));
  f public.student_fees%rowtype; c public.coupons%rowtype; r record;
  v_total integer; v_sum integer := 0; v_given integer := 0; v_disc integer; v_n integer := 0; v_left integer; v_cap integer; v_value integer;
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
  v_value := case when c.kind = 'fixed' then round(c.value::numeric * f.rate)::integer else 0 end;   -- US cents turned into this fee's own currency

  for r in select x.id, x.amount_paisa from public.student_fees x
           where x.charge_id = f.charge_id and x.student_id = auth.uid() and x.cancelled_at is null order by x.installment_no loop
    v_n := v_n + 1;
    v_cap := r.amount_paisa - 100;                                   -- at least 1.00 stays on every instalment
    if c.kind = 'percent' then
      v_disc := round(r.amount_paisa::numeric * c.value / 100)::integer;
    elsif v_n < v_left then
      v_disc := round(v_value::numeric * r.amount_paisa / v_total)::integer;   -- a fixed amount is shared out in proportion; the last takes the rest
      v_sum := v_sum + v_disc;
    else
      v_disc := v_value - v_sum;
    end if;
    v_disc := greatest(least(v_disc, v_cap), 0);
    if v_disc > 0 then
      update public.student_fees set discount_paisa = v_disc, discount_note = left('Code ' || c.code || ': ' || c.label, 140) where id = r.id;
      v_given := v_given + v_disc;
    end if;
  end loop;
  if v_given <= 0 then raise exception 'This fee is too small to take a discount' using errcode = '55000'; end if;

  insert into public.coupon_redemptions (coupon_id, academy_id, student_id, charge_id, fees_count, discount_paisa, currency, rate)
  values (c.id, f.academy_id, auth.uid(), f.charge_id, v_left, v_given, f.currency, f.rate);
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), f.academy_id, 'coupon.redeemed', 'coupon', c.id::text, jsonb_build_object('code', c.code, 'charge_id', f.charge_id, 'discount_paisa', v_given, 'currency', f.currency));
  return jsonb_build_object('discount_paisa', v_given, 'currency', f.currency, 'code', c.code, 'label', c.label);
end $$;

-- ------------------------------------------------------------------------------------------------------------- messages
create or replace function public.notify_fee_new() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_users(new.academy_id, array[new.student_id], 'fee_new', 'New fee: ' || new.title,
    public.fmt_money(new.amount_paisa - new.discount_paisa, new.currency) || ' due ' || to_char(new.due_on, 'FMDD Mon YYYY') ||
      case when new.installment_of > 1 then ' (' || new.installment_of || ' instalments)' else '' end,
    jsonb_build_object('title', new.title, 'amount_paisa', new.amount_paisa - new.discount_paisa, 'currency', new.currency, 'due_on', new.due_on, 'installments', new.installment_of),
    '/learn/fees', 'fee-new:' || new.charge_id || ':' || new.student_id, true);
  return new;
end $$;

create or replace function public.notify_fee_payment() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_title text; v_cur text; v_slug text; v_student text;
begin
  select f.title, f.currency into v_title, v_cur from public.student_fees f where f.id = new.fee_id;
  select slug into v_slug from public.academies where id = new.academy_id;
  if tg_op = 'INSERT' then
    if new.status = 'pending' then
      select coalesce(nullif(full_name, ''), 'A student') into v_student from public.profiles where id = new.student_id;
      perform public.notify_users(new.academy_id, array_remove(public.scope_holders(new.academy_id, 'fees'), new.student_id), 'payment_submitted',
        v_student || ' sent a payment of ' || public.fmt_money(new.amount_paisa, v_cur), v_title,
        jsonb_build_object('student', v_student, 'title', v_title, 'amount_paisa', new.amount_paisa, 'currency', v_cur), '/academy/' || v_slug || '/fees', 'payment-submitted:' || new.id, false);
    elsif new.status = 'approved' then
      perform public.notify_users(new.academy_id, array[new.student_id], 'payment_received', 'Payment received: ' || public.fmt_money(new.amount_paisa, v_cur), v_title || ' (receipt ' || new.receipt_no || ')',
        jsonb_build_object('title', v_title, 'amount_paisa', new.amount_paisa, 'currency', v_cur, 'receipt_no', new.receipt_no), '/learn/fees', 'payment-received:' || new.id, true);
    end if;
  elsif new.status is distinct from old.status then
    if old.status = 'pending' and new.status = 'approved' then
      perform public.notify_users(new.academy_id, array[new.student_id], 'payment_received', 'Payment received: ' || public.fmt_money(new.amount_paisa, v_cur), v_title || ' (receipt ' || new.receipt_no || ')',
        jsonb_build_object('title', v_title, 'amount_paisa', new.amount_paisa, 'currency', v_cur, 'receipt_no', new.receipt_no), '/learn/fees', 'payment-received:' || new.id, true);
    elsif old.status = 'pending' and new.status = 'rejected' and new.reject_reason is distinct from 'The fee was cancelled' then
      perform public.notify_users(new.academy_id, array[new.student_id], 'payment_rejected', 'Payment not accepted: ' || public.fmt_money(new.amount_paisa, v_cur), new.reject_reason,
        jsonb_build_object('title', v_title, 'amount_paisa', new.amount_paisa, 'currency', v_cur, 'reason', new.reject_reason), '/learn/fees', 'payment-rejected:' || new.id, true);
    elsif old.status = 'approved' and new.status = 'voided' then
      perform public.notify_users(new.academy_id, array[new.student_id], 'payment_voided', 'A payment was cancelled: ' || public.fmt_money(new.amount_paisa, v_cur), new.reject_reason,
        jsonb_build_object('title', v_title, 'amount_paisa', new.amount_paisa, 'currency', v_cur, 'receipt_no', new.receipt_no, 'reason', new.reject_reason), '/learn/fees', 'payment-voided:' || new.id, true);
    end if;
  end if;
  return new;
end $$;

create or replace function public.queue_fee_reminders(p_days integer default 3) returns integer
language plpgsql security definer set search_path = '' as $$
declare a record; r record; v_total integer := 0; v_days integer := greatest(0, least(coalesce(p_days, 3), 14)); v_week text := to_char(public.local_today(), 'IYYY-IW');
begin
  for a in select distinct f.academy_id from public.student_fees f join public.academies ac on ac.id = f.academy_id where f.cancelled_at is null and ac.status = 'active' loop
    for r in
      select * from public.fee_rows(a.academy_id) x
      where x.state in ('due', 'overdue') and x.balance_paisa > 0 and (x.state = 'overdue' or x.due_on <= public.local_today() + v_days)
      limit 2000
    loop
      v_total := v_total + public.notify_users(a.academy_id, array[r.student_id], case r.state when 'overdue' then 'fee_overdue' else 'fee_due' end,
        case r.state when 'overdue' then 'Overdue: ' else 'Due soon: ' end || r.title || ' (' || public.fmt_money(r.balance_paisa, r.currency) || ')',
        'Due ' || to_char(r.due_on, 'FMDD Mon YYYY') || case when r.installment_of > 1 then ', instalment ' || r.installment_no || ' of ' || r.installment_of else '' end,
        jsonb_build_object('title', r.title, 'balance_paisa', r.balance_paisa, 'currency', r.currency, 'due_on', r.due_on, 'installment_no', r.installment_no, 'installment_of', r.installment_of),
        '/learn/fees', case r.state when 'overdue' then 'fee-overdue:' || r.fee_id || ':' || v_week else 'fee-due:' || r.fee_id end, true);
    end loop;
  end loop;
  return v_total;
end $$;

-- ------------------------------------------------------------------------------------------------------- paying online
create or replace function public.start_online_payment(p_fee uuid, p_amount_paisa integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare f public.student_fees%rowtype; g public.academy_gateways%rowtype; v_paid bigint; v_pending bigint; v_left bigint; v_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into f from public.student_fees where id = p_fee for update;
  if not found or f.student_id <> auth.uid() then raise exception 'Fee not found' using errcode = 'P0002'; end if;
  if f.cancelled_at is not null then raise exception 'This fee was cancelled' using errcode = '55000'; end if;
  if not public.is_academy_student(f.academy_id) then raise exception 'Your account at this academy is not active' using errcode = '42501'; end if;
  select * into g from public.academy_gateways where academy_id = f.academy_id and enabled;
  if not found then raise exception 'This academy does not take online payments yet' using errcode = '55000'; end if;
  if p_amount_paisa is null or p_amount_paisa < 100 then raise exception 'Enter the amount you want to pay (at least %)', public.fmt_money(100, f.currency) using errcode = '22023'; end if;
  select coalesce(sum(amount_paisa) filter (where status = 'approved'), 0), coalesce(sum(amount_paisa) filter (where status = 'pending'), 0)
    into v_paid, v_pending from public.fee_payments where fee_id = p_fee;
  v_left := f.amount_paisa - f.discount_paisa - v_paid - v_pending;
  if v_left <= 0 then raise exception 'There is nothing left to pay on this fee' using errcode = '55000'; end if;
  if p_amount_paisa > v_left then raise exception 'Only % is still to pay on this fee', public.fmt_money(v_left, f.currency) using errcode = '22023'; end if;
  if (select count(*) from public.payment_intents where student_id = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Too many payment attempts. Please wait a little and try again.' using errcode = '55000';
  end if;
  update public.payment_intents set status = 'expired' where fee_id = p_fee and status in ('created', 'redirected');
  insert into public.payment_intents (academy_id, fee_id, student_id, amount_paisa, provider, mode)
  values (f.academy_id, p_fee, auth.uid(), p_amount_paisa, g.provider, g.mode) returning id into v_id;
  return jsonb_build_object('intent_id', v_id, 'academy_id', f.academy_id, 'provider', g.provider, 'mode', g.mode, 'amount_paisa', p_amount_paisa, 'currency', f.currency, 'fee_title', f.title);
end $$;

-- ------------------------------------------------------------------------------------------------------------- insights
-- The same screen as before; the fee figures (collected, overdue) are now in US CENTS so rupees, pounds and dollars add up.
create or replace function public.academy_insights(p_academy uuid, p_weeks integer default 12) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_weeks integer := greatest(4, least(coalesce(p_weeks, 12), 26));
  v_today date := public.local_today();
  v_first date := date_trunc('week', v_today::timestamp)::date - 7 * (v_weeks - 1);
  v_from timestamptz := v_first::timestamp at time zone 'Asia/Karachi';
  v_90 timestamptz := (v_today - 89)::timestamp at time zone 'Asia/Karachi';
  v_8w timestamptz := (v_today - 55)::timestamp at time zone 'Asia/Karachi';
  r jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.academies where id = p_academy and deleted_at is null) then raise exception 'Academy not found' using errcode = 'P0002'; end if;

  select jsonb_build_object(
    'today', v_today,
    'students_now', (select count(*) from public.memberships where academy_id = p_academy and role = 'student' and status = 'active'),

    -- One row per week, oldest first, with a zero for a quiet week.
    'weeks', (
      select jsonb_agg(jsonb_build_object(
               'week', w.d, 'students', coalesce(s.n, 0), 'enrolments', coalesce(e.n, 0), 'applications', coalesce(a.n, 0),
               'questions', coalesce(q.n, 0), 'marked', coalesce(t.marked, 0), 'present', coalesce(t.present, 0)) order by w.d)
      from (select (v_first + 7 * g)::date as d from generate_series(0, v_weeks - 1) g) w
      left join (select date_trunc('week', m.created_at at time zone 'Asia/Karachi')::date as d, count(*) as n
                 from public.memberships m where m.academy_id = p_academy and m.role = 'student' and m.created_at >= v_from group by 1) s on s.d = w.d
      left join (select date_trunc('week', x.enrolled_at at time zone 'Asia/Karachi')::date as d, count(*) as n
                 from public.enrollments x join public.courses c on c.id = x.course_id
                 where c.academy_id = p_academy and x.enrolled_at >= v_from group by 1) e on e.d = w.d
      left join (select date_trunc('week', x.created_at at time zone 'Asia/Karachi')::date as d, count(*) as n
                 from public.admissions x where x.academy_id = p_academy and x.created_at >= v_from group by 1) a on a.d = w.d
      left join (select date_trunc('week', x.created_at at time zone 'Asia/Karachi')::date as d, count(*) as n
                 from public.enquiries x where x.academy_id = p_academy and x.created_at >= v_from group by 1) q on q.d = w.d
      left join (select date_trunc('week', s2.starts_at at time zone 'Asia/Karachi')::date as d, count(*) as marked,
                        count(*) filter (where x.status in ('present', 'late')) as present
                 from public.class_attendance x join public.class_sessions s2 on s2.id = x.session_id
                 where x.academy_id = p_academy and x.status <> 'excused' and s2.starts_at >= v_from group by 1) t on t.d = w.d),

    -- What became of the applications that arrived in the last 90 days (their state now), and how long a decision took.
    'applications', (
      select jsonb_build_object(
               'received', count(*), 'waiting', count(*) filter (where status = 'new'), 'contacted', count(*) filter (where status = 'contacted'),
               'approved', count(*) filter (where status = 'approved'), 'rejected', count(*) filter (where status = 'rejected'),
               'withdrawn', count(*) filter (where status = 'withdrawn'),
               'median_hours', round((percentile_cont(0.5) within group (order by extract(epoch from (decided_at - created_at)) / 3600.0)
                                      filter (where status in ('approved', 'rejected') and decided_at is not null))::numeric, 1))
      from public.admissions where academy_id = p_academy and created_at >= v_90),

    -- Anything that has been waiting more than three days for a reply.
    'waiting', jsonb_build_object(
      'applications', (select count(*) from public.admissions where academy_id = p_academy and status = 'new' and created_at < now() - interval '3 days'),
      'questions', (select count(*) from public.enquiries where academy_id = p_academy and status = 'new' and created_at < now() - interval '3 days')),

    -- Attendance by batch over the last eight weeks, lowest first, so the batches that need attention come first.
    'batches', (
      select coalesce(jsonb_agg(b order by (b ->> 'rate')::numeric, b ->> 'name'), '[]'::jsonb) from (
        select jsonb_build_object(
                 'id', ab.id, 'name', ab.name, 'course', k.title, 'status', ab.status,
                 'students', (select count(*) from public.batch_students bs where bs.batch_id = ab.id and bs.status = 'active'),
                 'classes', count(distinct s2.id), 'marked', count(*),
                 'present', count(*) filter (where x.status in ('present', 'late')),
                 'rate', round(100.0 * count(*) filter (where x.status in ('present', 'late')) / count(*), 0)) as b
        from public.class_attendance x
        join public.class_sessions s2 on s2.id = x.session_id
        join public.academy_batches ab on ab.id = x.batch_id
        left join public.courses k on k.id = ab.course_id
        where x.academy_id = p_academy and x.status <> 'excused' and s2.starts_at >= v_8w and ab.status <> 'archived'
        group by ab.id, ab.name, ab.status, k.title
        order by count(*) filter (where x.status in ('present', 'late')) * 1.0 / count(*), ab.name
        limit 30) z),

    -- Students who were absent from three or more of their last five marked classes in a batch (within eight weeks), with any overdue fees.
    'check_in', (
      select coalesce(jsonb_agg(c order by (c ->> 'absent')::int desc, c ->> 'name'), '[]'::jsonb) from (
        select jsonb_build_object(
                 'student_id', l.student_id, 'name', coalesce(nullif(pr.full_name, ''), 'A student'), 'batch', ab.name,
                 'absent', l.absent, 'of', l.total,
                 'overdue_paisa', coalesce((select sum(round(f.balance_paisa / f.rate)) from public.fee_rows(p_academy, l.student_id) f where f.state = 'overdue'), 0)) as c
        from (
          select z.student_id, z.batch_id, count(*) filter (where z.status = 'absent') as absent, count(*) as total
          from (
            select x.student_id, x.batch_id, x.status,
                   row_number() over (partition by x.student_id, x.batch_id order by s2.starts_at desc) as rn
            from public.class_attendance x
            join public.class_sessions s2 on s2.id = x.session_id
            where x.academy_id = p_academy and x.status <> 'excused' and s2.starts_at >= v_8w) z
          where z.rn <= 5
          group by z.student_id, z.batch_id
          having count(*) >= 3 and count(*) filter (where z.status = 'absent') >= 3) l
        join public.academy_batches ab on ab.id = l.batch_id and ab.status <> 'archived'
        join public.batch_students bs on bs.batch_id = l.batch_id and bs.student_id = l.student_id and bs.status = 'active'
        join public.memberships m on m.academy_id = p_academy and m.user_id = l.student_id and m.role = 'student' and m.status = 'active'
        left join public.profiles pr on pr.id = l.student_id
        limit 25) y),

    -- Fees: what came in over the last 30 days against the 30 before, and what is overdue now.
    'fees', jsonb_build_object(
      'collected_30d', (select coalesce(sum(round(p.amount_paisa / sf.rate)), 0) from public.fee_payments p join public.student_fees sf on sf.id = p.fee_id
                        where p.academy_id = p_academy and p.status = 'approved' and p.paid_on > v_today - 30 and p.paid_on <= v_today),
      'collected_prev_30d', (select coalesce(sum(round(p.amount_paisa / sf.rate)), 0) from public.fee_payments p join public.student_fees sf on sf.id = p.fee_id
                             where p.academy_id = p_academy and p.status = 'approved' and p.paid_on > v_today - 60 and p.paid_on <= v_today - 30),
      'overdue_paisa', (select coalesce(sum(round(f.balance_paisa / f.rate)), 0) from public.fee_rows(p_academy) f where f.state = 'overdue'),
      'overdue_fees', (select count(*) from public.fee_rows(p_academy) f where f.state = 'overdue'),
      'overdue_students', (select count(distinct f.student_id) from public.fee_rows(p_academy) f where f.state = 'overdue')),

    -- The students' own reviews (hidden ones left out).
    'reviews', (select jsonb_build_object('count', count(*), 'average', round(avg(rating)::numeric, 1))
                from public.academy_reviews where academy_id = p_academy and not hidden)
  ) into r;
  return r;
end $$;

revoke all on function public.academy_insights(uuid, integer) from public, anon;
grant execute on function public.academy_insights(uuid, integer) to authenticated;

-- ------------------------------------------------------------------------------------------------ online payments list
-- The same list as before, with the currency of each attempt at the end (an attempt is always in its fee's own currency).
drop function public.list_payment_intents(uuid, text, integer);
create function public.list_payment_intents(p_academy uuid, p_status text default null, p_limit integer default 100)
returns table (id uuid, student_id uuid, student_name text, fee_id uuid, fee_title text, amount_paisa integer, provider text, mode text, status text, note text,
               payment_id uuid, receipt_no text, created_at timestamptz, currency text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('created', 'redirected', 'paid', 'failed', 'expired', 'review', 'resolved', 'refunded') then
    raise exception 'Unknown status' using errcode = '22023';
  end if;
  return query
    select i.id, i.student_id, coalesce(nullif(pr.full_name, ''), 'Student'), i.fee_id, f.title, i.amount_paisa, i.provider, i.mode, i.status, i.note, i.payment_id, p.receipt_no, i.created_at, f.currency
    from public.payment_intents i
    join public.student_fees f on f.id = i.fee_id
    left join public.profiles pr on pr.id = i.student_id
    left join public.fee_payments p on p.id = i.payment_id
    where i.academy_id = p_academy and (p_status is null or i.status = p_status)
    order by (i.status = 'review') desc, i.created_at desc
    limit greatest(least(coalesce(p_limit, 100), 500), 1);
end $$;
revoke execute on function public.list_payment_intents(uuid, text, integer) from public, anon;
grant execute on function public.list_payment_intents(uuid, text, integer) to authenticated;
