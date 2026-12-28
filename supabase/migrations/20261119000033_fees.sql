-- Migration 33: the fee ledger. An academy charges its students (one fee, or a fee split into instalments, for one student or a whole
-- batch), records what it collects, and lets students send proof of a bank or wallet transfer for the academy to approve.
-- Every approved payment gets a receipt number. Money is in paisa (1/100 of a rupee), always whole numbers.
--
-- Who may do what: the owner, a full administrator and a helper holding the "fees" scope (migration 31) run the ledger. Teachers
-- and other helpers see none of it. A student sees only their own fees and payments. Clients can only read; every change goes
-- through a function that checks the rules and explains a refusal in plain words.
--
-- The academy's own money is not handled here: students pay the academy directly (bank, JazzCash, Easypaisa, cash) and the
-- academy marks it received. The platform never holds student fees.

-- "Today" for due dates and overdue checks. One place to change if the platform ever serves another time zone.
create function public.local_today() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Karachi')::date; $$;

-- ----------------------------------------------------------------------------------------------------------------- tables
create table public.fee_settings (
  academy_id uuid primary key references public.academies (id) on delete cascade,
  payment_instructions text check (payment_instructions is null or char_length(payment_instructions) <= 1500),
  receipt_prefix text not null default 'R' check (receipt_prefix ~ '^[A-Z0-9]{1,6}$'),
  next_receipt integer not null default 1 check (next_receipt >= 1),
  receipt_footer text check (receipt_footer is null or char_length(receipt_footer) <= 300),
  updated_at timestamptz not null default now()
);
create trigger fee_settings_touch before update on public.fee_settings for each row execute function public.touch_updated_at();

create table public.student_fees (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  charge_id uuid not null,                                 -- every fee made by one "charge students" action shares this
  student_id uuid not null references auth.users (id) on delete cascade,
  batch_id uuid references public.academy_batches (id) on delete set null,
  course_id uuid references public.courses (id) on delete set null,
  title text not null check (char_length(title) between 2 and 140),
  installment_no integer not null default 1 check (installment_no >= 1),
  installment_of integer not null default 1 check (installment_of between 1 and 24),
  amount_paisa integer not null check (amount_paisa between 100 and 500000000),
  discount_paisa integer not null default 0 check (discount_paisa >= 0),
  discount_note text check (discount_note is null or char_length(discount_note) <= 140),
  due_on date not null,
  note text check (note is null or char_length(note) <= 300),
  cancelled_at timestamptz,
  cancel_reason text check (cancel_reason is null or char_length(cancel_reason) <= 300),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (discount_paisa < amount_paisa),
  check (installment_no <= installment_of)
);
create index student_fees_student_idx on public.student_fees (academy_id, student_id, due_on);
create index student_fees_due_idx on public.student_fees (academy_id, due_on) where cancelled_at is null;
create index student_fees_charge_idx on public.student_fees (charge_id);
create unique index student_fees_no_double_idx on public.student_fees (academy_id, student_id, lower(title), due_on, installment_no) where cancelled_at is null;
create trigger student_fees_touch before update on public.student_fees for each row execute function public.touch_updated_at();

create table public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  fee_id uuid not null references public.student_fees (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  amount_paisa integer not null check (amount_paisa > 0),
  method text not null check (method in ('cash', 'bank_transfer', 'jazzcash', 'easypaisa', 'card', 'other')),
  reference text check (reference is null or char_length(reference) between 3 and 64),
  paid_on date not null default current_date,
  status text not null default 'approved' check (status in ('pending', 'approved', 'rejected', 'voided')),
  source text not null check (source in ('academy', 'student')),
  proof_path text,                                         -- object name in the private fee-proofs bucket
  note text check (note is null or char_length(note) <= 300),
  receipt_no text,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  reject_reason text check (reject_reason is null or char_length(reject_reason) <= 300),
  recorded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (status not in ('approved', 'voided') or receipt_no is not null),
  check (source <> 'student' or proof_path is not null)
);
create index fee_payments_fee_idx on public.fee_payments (fee_id);
create index fee_payments_academy_idx on public.fee_payments (academy_id, status, created_at desc);
create index fee_payments_student_idx on public.fee_payments (student_id, created_at desc);
create unique index fee_payments_receipt_idx on public.fee_payments (academy_id, receipt_no) where receipt_no is not null;
-- The same transaction ID cannot back two live payments in one academy.
create unique index fee_payments_reference_idx on public.fee_payments (academy_id, lower(reference)) where reference is not null and status in ('pending', 'approved');

-- ------------------------------------------------------------------------------------------------------------ RLS (read only)
alter table public.fee_settings enable row level security;
alter table public.student_fees enable row level security;
alter table public.fee_payments enable row level security;

create policy fee_settings_read on public.fee_settings for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'fees') or public.is_academy_student(academy_id));
create policy student_fees_read on public.student_fees for select to authenticated
  using (student_id = auth.uid() or public.is_super_admin() or public.has_scope(academy_id, 'fees'));
create policy fee_payments_read on public.fee_payments for select to authenticated
  using (student_id = auth.uid() or public.is_super_admin() or public.has_scope(academy_id, 'fees'));

revoke all on public.fee_settings, public.student_fees, public.fee_payments from anon, authenticated;
grant select on public.fee_settings, public.student_fees, public.fee_payments to authenticated;

-- ------------------------------------------------------------------------------------------- storage: private payment proofs
-- Object names are <academy_id>/<student_id>/<anything>/<file>. A student uploads into their own folder of an academy they belong
-- to; they and that academy's fee staff read it. The bucket is not public.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('fee-proofs', 'fee-proofs', false, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy fee_proofs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'fee-proofs' and (storage.foldername(name))[2] = auth.uid()::text
    and public.is_academy_student(((storage.foldername(name))[1])::uuid));
create policy fee_proofs_read on storage.objects for select to authenticated
  using (bucket_id = 'fee-proofs' and ((storage.foldername(name))[2] = auth.uid()::text
    or public.is_super_admin() or public.has_scope(((storage.foldername(name))[1])::uuid, 'fees')));

-- ------------------------------------------------------------------------------------------------------- internal helpers
-- Every fee with what has been paid, what is waiting for approval, what is left, and its state. No permission check: callers add it.
create function public.fee_rows(p_academy uuid, p_student uuid default null)
returns table (fee_id uuid, charge_id uuid, student_id uuid, batch_id uuid, title text, installment_no integer, installment_of integer,
               amount_paisa integer, discount_paisa integer, net_paisa integer, paid_paisa bigint, pending_paisa bigint, balance_paisa bigint,
               due_on date, state text, note text, discount_note text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select f.id, f.charge_id, f.student_id, f.batch_id, f.title, f.installment_no, f.installment_of, f.amount_paisa, f.discount_paisa,
         f.amount_paisa - f.discount_paisa, coalesce(x.paid, 0)::bigint, coalesce(x.pending, 0)::bigint,
         greatest(f.amount_paisa - f.discount_paisa - coalesce(x.paid, 0), 0)::bigint, f.due_on,
         case when f.cancelled_at is not null then 'cancelled'
              when f.amount_paisa - f.discount_paisa - coalesce(x.paid, 0) <= 0 then 'paid'
              when f.due_on < public.local_today() then 'overdue' else 'due' end,
         f.note, f.discount_note, f.created_at
  from public.student_fees f
  left join lateral (
    select sum(p.amount_paisa) filter (where p.status = 'approved') as paid, sum(p.amount_paisa) filter (where p.status = 'pending') as pending
    from public.fee_payments p where p.fee_id = f.id
  ) x on true
  where f.academy_id = p_academy and (p_student is null or f.student_id = p_student);
$$;

-- The next receipt number for an academy, e.g. R-00042. Atomic: two payments approved at once get different numbers.
create function public.allocate_receipt(p_academy uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_prefix text; v_no integer;
begin
  insert into public.fee_settings (academy_id) values (p_academy) on conflict (academy_id) do nothing;
  update public.fee_settings set next_receipt = next_receipt + 1 where academy_id = p_academy returning receipt_prefix, next_receipt - 1 into v_prefix, v_no;
  return v_prefix || '-' || lpad(v_no::text, 5, '0');
end $$;

revoke all on function public.fee_rows(uuid, uuid), public.allocate_receipt(uuid), public.local_today() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------- settings
create function public.save_fee_settings(p_academy uuid, p_instructions text default null, p_prefix text default 'R', p_footer text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_ins text := nullif(trim(coalesce(p_instructions, '')), ''); v_foot text := nullif(trim(coalesce(p_footer, '')), ''); v_prefix text := upper(trim(coalesce(p_prefix, 'R')));
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v_ins is not null and char_length(v_ins) > 1500 then raise exception 'Keep the payment instructions under 1500 characters' using errcode = '22023'; end if;
  if v_foot is not null and char_length(v_foot) > 300 then raise exception 'Keep the receipt footer under 300 characters' using errcode = '22023'; end if;
  if v_prefix !~ '^[A-Z0-9]{1,6}$' then raise exception 'The receipt prefix is 1 to 6 letters or digits' using errcode = '22023'; end if;
  insert into public.fee_settings (academy_id, payment_instructions, receipt_prefix, receipt_footer) values (p_academy, v_ins, v_prefix, v_foot)
  on conflict (academy_id) do update set payment_instructions = excluded.payment_instructions, receipt_prefix = excluded.receipt_prefix, receipt_footer = excluded.receipt_footer;
end $$;

-- ------------------------------------------------------------------------------------------------------------- charging
-- Charge students: a list, a whole batch, or both. p_installments > 1 splits it into equal parts due p_every_months apart; any leftover
-- paisa goes on the last part. A discount is spread across the parts in proportion.
create function public.create_fees(
  p_academy uuid, p_title text, p_amount_paisa integer, p_due_on date, p_students uuid[] default null, p_batch uuid default null, p_course uuid default null,
  p_discount_paisa integer default 0, p_discount_note text default null, p_installments integer default 1, p_every_months integer default 1, p_note text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_title text := nullif(trim(coalesce(p_title, '')), ''); v_note text := nullif(trim(coalesce(p_note, '')), ''); v_dnote text := nullif(trim(coalesce(p_discount_note, '')), '');
  v_ids uuid[]; v_charge uuid := gen_random_uuid(); v_base integer; v_rem integer; v_amt integer; v_disc integer; v_disc_sum integer := 0; v_i integer; v_clash integer;
  v_dates date[] := '{}'; v_discount integer := coalesce(p_discount_paisa, 0); v_n integer := coalesce(p_installments, 1); v_every integer := coalesce(p_every_months, 1);
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v_title is null or char_length(v_title) not between 2 and 140 then raise exception 'Give the fee a name of 2 to 140 characters' using errcode = '22023'; end if;
  if p_amount_paisa is null or p_amount_paisa not between 100 and 500000000 then raise exception 'The amount must be between Rs 1 and Rs 5,000,000' using errcode = '22023'; end if;
  if v_discount < 0 or v_discount >= p_amount_paisa then raise exception 'The discount must be less than the fee' using errcode = '22023'; end if;
  if v_n not between 1 and 24 then raise exception 'Choose 1 to 24 instalments' using errcode = '22023'; end if;
  if v_every not between 1 and 12 then raise exception 'Instalments can be 1 to 12 months apart' using errcode = '22023'; end if;
  if p_amount_paisa / v_n < 100 then raise exception 'Each instalment must be at least Rs 1' using errcode = '22023'; end if;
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

  for v_i in 1..v_n loop v_dates := v_dates || (p_due_on + make_interval(months => (v_i - 1) * v_every))::date; end loop;
  select count(distinct f.student_id) into v_clash from public.student_fees f
    where f.academy_id = p_academy and f.student_id = any (v_ids) and lower(f.title) = lower(v_title) and f.cancelled_at is null and f.due_on = any (v_dates);
  if v_clash > 0 then
    raise exception '% of these students already have a fee called "%" due on the same date. Change the name or the date.', v_clash, v_title using errcode = '23505';
  end if;

  v_base := p_amount_paisa / v_n; v_rem := p_amount_paisa - v_base * v_n;
  for v_i in 1..v_n loop
    v_amt := v_base + case when v_i = v_n then v_rem else 0 end;
    v_disc := case when v_i < v_n then round(v_amt::numeric * v_discount / p_amount_paisa)::integer else v_discount - v_disc_sum end;
    v_disc := greatest(least(v_disc, v_amt - 1), 0);
    v_disc_sum := v_disc_sum + v_disc;
    insert into public.student_fees (academy_id, charge_id, student_id, batch_id, course_id, title, installment_no, installment_of, amount_paisa, discount_paisa, discount_note, due_on, note, created_by)
    select p_academy, v_charge, s, p_batch, p_course, v_title, v_i, v_n, v_amt, v_disc, case when v_disc > 0 then v_dnote end, v_dates[v_i], v_note, auth.uid()
    from unnest(v_ids) s;
  end loop;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'fees.charged', 'fee_charge', v_charge::text,
          jsonb_build_object('title', v_title, 'students', cardinality(v_ids), 'installments', v_n, 'amount_paisa', p_amount_paisa, 'discount_paisa', v_discount));
  return jsonb_build_object('charge_id', v_charge, 'students', cardinality(v_ids), 'fees', cardinality(v_ids) * v_n);
end $$;

-- Change the name, due date, discount or note of one fee. The amount is fixed: cancel and charge again to change it.
create function public.update_fee(p_fee uuid, p_title text, p_due_on date, p_discount_paisa integer default 0, p_discount_note text default null, p_note text default null) returns void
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
  if f.amount_paisa - v_disc < v_paid then raise exception 'Rs % has already been paid on this fee, so the discount cannot be that large', (v_paid / 100) using errcode = '22023'; end if;
  if exists (select 1 from public.student_fees x where x.academy_id = f.academy_id and x.student_id = f.student_id and lower(x.title) = lower(v_title) and x.due_on = p_due_on
             and x.installment_no = f.installment_no and x.cancelled_at is null and x.id <> p_fee) then
    raise exception 'This student already has a fee with that name and due date' using errcode = '23505';
  end if;
  update public.student_fees set title = v_title, due_on = p_due_on, discount_paisa = v_disc, discount_note = case when v_disc > 0 then nullif(trim(coalesce(p_discount_note, '')), '') end,
    note = nullif(trim(coalesce(p_note, '')), '') where id = p_fee;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), f.academy_id, 'fee.updated', 'fee', p_fee::text, jsonb_build_object('due_on', p_due_on, 'discount_paisa', v_disc));
end $$;

-- Cancel every fee of one charge that has nothing paid on it. Returns how many were cancelled and how many were kept.
create function public.cancel_charge(p_academy uuid, p_charge uuid, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_reason text := nullif(trim(coalesce(p_reason, '')), ''); v_cancelled integer; v_kept integer;
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v_reason is not null and char_length(v_reason) > 300 then raise exception 'Keep the reason under 300 characters' using errcode = '22023'; end if;
  if not exists (select 1 from public.student_fees where academy_id = p_academy and charge_id = p_charge) then raise exception 'Fee not found' using errcode = 'P0002'; end if;
  update public.fee_payments set status = 'rejected', decided_by = auth.uid(), decided_at = now(), reject_reason = 'The fee was cancelled'
    where status = 'pending' and fee_id in (select id from public.student_fees where academy_id = p_academy and charge_id = p_charge and cancelled_at is null
      and not exists (select 1 from public.fee_payments a where a.fee_id = student_fees.id and a.status = 'approved'));
  with c as (
    update public.student_fees f set cancelled_at = now(), cancel_reason = v_reason
    where f.academy_id = p_academy and f.charge_id = p_charge and f.cancelled_at is null
      and not exists (select 1 from public.fee_payments a where a.fee_id = f.id and a.status = 'approved')
    returning 1
  ) select count(*) into v_cancelled from c;
  select count(*) into v_kept from public.student_fees f where f.academy_id = p_academy and f.charge_id = p_charge and f.cancelled_at is null;
  if v_cancelled > 0 then
    insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
    values (auth.uid(), p_academy, 'fees.cancelled', 'fee_charge', p_charge::text, jsonb_build_object('cancelled', v_cancelled, 'kept', v_kept));
  end if;
  return jsonb_build_object('cancelled', v_cancelled, 'kept', v_kept);
end $$;

-- ---------------------------------------------------------------------------------------------------------------- payments
-- The academy records money it received (cash handed over, a transfer it can see). Approved straight away with a receipt number.
create function public.record_fee_payment(p_fee uuid, p_amount_paisa integer, p_method text, p_reference text default null, p_paid_on date default null, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare f public.student_fees%rowtype; v_paid bigint; v_ref text := nullif(trim(coalesce(p_reference, '')), ''); v_on date := coalesce(p_paid_on, public.local_today()); v_id uuid; v_receipt text;
begin
  select * into f from public.student_fees where id = p_fee for update;
  if not found or not (public.is_super_admin() or public.has_scope(f.academy_id, 'fees')) then raise exception 'Fee not found' using errcode = 'P0002'; end if;
  if f.cancelled_at is not null then raise exception 'This fee was cancelled' using errcode = '55000'; end if;
  if p_method not in ('cash', 'bank_transfer', 'jazzcash', 'easypaisa', 'card', 'other') then raise exception 'Choose how it was paid' using errcode = '22023'; end if;
  if p_amount_paisa is null or p_amount_paisa < 100 then raise exception 'Enter the amount received (at least Rs 1)' using errcode = '22023'; end if;
  if v_ref is not null and char_length(v_ref) not between 3 and 64 then raise exception 'The reference is 3 to 64 characters' using errcode = '22023'; end if;
  if v_on > public.local_today() then raise exception 'The payment date cannot be in the future' using errcode = '22023'; end if;
  if v_on < public.local_today() - 730 then raise exception 'That payment date is too far back' using errcode = '22023'; end if;
  select coalesce(sum(amount_paisa), 0) into v_paid from public.fee_payments where fee_id = p_fee and status = 'approved';
  if p_amount_paisa > f.amount_paisa - f.discount_paisa - v_paid then
    raise exception 'Only Rs % is still owed on this fee', ((f.amount_paisa - f.discount_paisa - v_paid) / 100) using errcode = '22023';
  end if;
  if v_ref is not null and exists (select 1 from public.fee_payments where academy_id = f.academy_id and lower(reference) = lower(v_ref) and status in ('pending', 'approved')) then
    raise exception 'That reference has already been recorded' using errcode = '23505';
  end if;
  v_receipt := public.allocate_receipt(f.academy_id);
  insert into public.fee_payments (academy_id, fee_id, student_id, amount_paisa, method, reference, paid_on, status, source, note, receipt_no, decided_by, decided_at, recorded_by)
  values (f.academy_id, p_fee, f.student_id, p_amount_paisa, p_method, v_ref, v_on, 'approved', 'academy', nullif(trim(coalesce(p_note, '')), ''), v_receipt, auth.uid(), now(), auth.uid())
  returning id into v_id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), f.academy_id, 'fee_payment.recorded', 'fee_payment', v_id::text, jsonb_build_object('amount_paisa', p_amount_paisa, 'method', p_method, 'receipt', v_receipt));
  return v_id;
end $$;

-- A student says they paid and attaches the transfer screenshot or receipt. It waits for the academy to approve.
create function public.submit_fee_payment(p_fee uuid, p_amount_paisa integer, p_method text, p_reference text, p_proof_path text, p_paid_on date default null, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare f public.student_fees%rowtype; v_paid bigint; v_pending bigint; v_ref text := nullif(trim(coalesce(p_reference, '')), ''); v_on date := coalesce(p_paid_on, public.local_today()); v_id uuid; v_prefix text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into f from public.student_fees where id = p_fee for update;
  if not found or f.student_id <> auth.uid() then raise exception 'Fee not found' using errcode = 'P0002'; end if;
  if f.cancelled_at is not null then raise exception 'This fee was cancelled' using errcode = '55000'; end if;
  if not public.is_academy_student(f.academy_id) then raise exception 'Your account at this academy is not active' using errcode = '42501'; end if;
  if p_method not in ('bank_transfer', 'jazzcash', 'easypaisa', 'card', 'other') then raise exception 'Choose how you paid. Cash is recorded by the academy.' using errcode = '22023'; end if;
  if p_amount_paisa is null or p_amount_paisa < 100 then raise exception 'Enter the amount you paid (at least Rs 1)' using errcode = '22023'; end if;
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
    raise exception 'Only Rs % is still owed on this fee', (greatest(f.amount_paisa - f.discount_paisa - v_paid - v_pending, 0) / 100) using errcode = '22023';
  end if;
  if exists (select 1 from public.fee_payments where academy_id = f.academy_id and lower(reference) = lower(v_ref) and status in ('pending', 'approved')) then
    raise exception 'That transaction ID has already been submitted' using errcode = '23505';
  end if;
  insert into public.fee_payments (academy_id, fee_id, student_id, amount_paisa, method, reference, paid_on, status, source, proof_path, note, recorded_by)
  values (f.academy_id, p_fee, auth.uid(), p_amount_paisa, p_method, v_ref, v_on, 'pending', 'student', p_proof_path, nullif(trim(coalesce(p_note, '')), ''), auth.uid())
  returning id into v_id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), f.academy_id, 'fee_payment.submitted', 'fee_payment', v_id::text, jsonb_build_object('amount_paisa', p_amount_paisa, 'method', p_method));
  return v_id;
end $$;

-- Approve or reject a payment a student submitted.
create function public.decide_fee_payment(p_payment uuid, p_approve boolean, p_reason text default null) returns void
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
      raise exception 'Only Rs % is still owed on this fee, less than this payment', ((f.amount_paisa - f.discount_paisa - v_paid) / 100) using errcode = '22023';
    end if;
    update public.fee_payments set status = 'approved', receipt_no = public.allocate_receipt(p.academy_id), decided_by = auth.uid(), decided_at = now(), reject_reason = null where id = p_payment;
  else
    if v_reason is null then raise exception 'Tell the student why the payment was rejected' using errcode = '22023'; end if;
    update public.fee_payments set status = 'rejected', decided_by = auth.uid(), decided_at = now(), reject_reason = v_reason where id = p_payment;
  end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p.academy_id, case when p_approve then 'fee_payment.approved' else 'fee_payment.rejected' end, 'fee_payment', p_payment::text, jsonb_build_object('amount_paisa', p.amount_paisa));
end $$;

-- Take back a payment that was recorded by mistake. The receipt number stays on file, marked void.
create function public.void_fee_payment(p_payment uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.fee_payments%rowtype; v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  select * into p from public.fee_payments where id = p_payment for update;
  if not found or not (public.is_super_admin() or public.has_scope(p.academy_id, 'fees')) then raise exception 'Payment not found' using errcode = 'P0002'; end if;
  if p.status <> 'approved' then raise exception 'Only an approved payment can be voided' using errcode = '55000'; end if;
  if v_reason is null or char_length(v_reason) not between 3 and 300 then raise exception 'Say why this payment is being voided (3 to 300 characters)' using errcode = '22023'; end if;
  update public.fee_payments set status = 'voided', decided_by = auth.uid(), decided_at = now(), reject_reason = v_reason where id = p_payment;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p.academy_id, 'fee_payment.voided', 'fee_payment', p_payment::text, jsonb_build_object('amount_paisa', p.amount_paisa, 'receipt', p.receipt_no, 'reason', v_reason));
end $$;

-- ----------------------------------------------------------------------------------------------------------------- reading
-- The academy's ledger. p_state: due, overdue, open (due or overdue), paid, cancelled; null = everything. p_limit up to 5000 so it can feed a CSV.
create function public.fee_ledger(
  p_academy uuid, p_state text default null, p_student uuid default null, p_batch uuid default null, p_charge uuid default null,
  p_from date default null, p_to date default null, p_limit integer default 200, p_offset integer default 0
) returns table (fee_id uuid, charge_id uuid, student_id uuid, student_name text, batch_id uuid, batch_name text, title text, installment_no integer, installment_of integer,
                 amount_paisa integer, discount_paisa integer, net_paisa integer, paid_paisa bigint, pending_paisa bigint, balance_paisa bigint,
                 due_on date, state text, note text, discount_note text, created_at timestamptz, total_rows bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_state is not null and p_state not in ('due', 'overdue', 'open', 'paid', 'cancelled') then raise exception 'Unknown fee state' using errcode = '22023'; end if;
  return query
  select r.fee_id, r.charge_id, r.student_id, coalesce(nullif(pr.full_name, ''), 'Student'), r.batch_id, b.name, r.title, r.installment_no, r.installment_of,
         r.amount_paisa, r.discount_paisa, r.net_paisa, r.paid_paisa, r.pending_paisa, r.balance_paisa, r.due_on, r.state, r.note, r.discount_note, r.created_at,
         count(*) over ()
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
create function public.my_fees(p_academy uuid)
returns table (fee_id uuid, title text, installment_no integer, installment_of integer, amount_paisa integer, discount_paisa integer, net_paisa integer,
               paid_paisa bigint, pending_paisa bigint, balance_paisa bigint, due_on date, state text, note text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return query
  select r.fee_id, r.title, r.installment_no, r.installment_of, r.amount_paisa, r.discount_paisa, r.net_paisa, r.paid_paisa, r.pending_paisa, r.balance_paisa, r.due_on, r.state, r.note
  from public.fee_rows(p_academy, auth.uid()) r
  where r.state <> 'cancelled'
  order by (r.state = 'paid'), r.due_on, r.installment_no;
end $$;

-- Payments for the academy: the approval queue (p_status 'pending') or the receipts book (approved, voided, or null for all).
create function public.fee_payment_list(
  p_academy uuid, p_status text default null, p_from date default null, p_to date default null, p_limit integer default 200, p_offset integer default 0
) returns table (payment_id uuid, fee_id uuid, student_id uuid, student_name text, fee_title text, installment_no integer, installment_of integer, amount_paisa integer,
                 method text, reference text, paid_on date, status text, source text, proof_path text, note text, receipt_no text, reject_reason text,
                 decided_at timestamptz, created_at timestamptz, total_rows bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('pending', 'approved', 'rejected', 'voided') then raise exception 'Unknown payment status' using errcode = '22023'; end if;
  return query
  select x.id, x.fee_id, x.student_id, coalesce(nullif(pr.full_name, ''), 'Student'), f.title, f.installment_no, f.installment_of, x.amount_paisa, x.method, x.reference,
         x.paid_on, x.status, x.source, x.proof_path, x.note, x.receipt_no, x.reject_reason, x.decided_at, x.created_at, count(*) over ()
  from public.fee_payments x
  join public.student_fees f on f.id = x.fee_id
  left join public.profiles pr on pr.id = x.student_id
  where x.academy_id = p_academy and (p_status is null or x.status = p_status)
    and (p_from is null or x.paid_on >= p_from) and (p_to is null or x.paid_on <= p_to)
  order by case when x.status = 'pending' then 0 else 1 end, case when x.status = 'pending' then x.created_at end asc, x.paid_on desc, x.created_at desc
  limit greatest(1, least(coalesce(p_limit, 200), 5000)) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- The headline numbers. Billed uses due dates in the range, collected uses payment dates in the range; owed and overdue are as of today.
create function public.fee_summary(p_academy uuid, p_from date default null, p_to date default null)
returns table (billed_paisa bigint, collected_paisa bigint, outstanding_paisa bigint, overdue_paisa bigint, overdue_students integer, pending_count integer, pending_paisa bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select
    coalesce((select sum(r.net_paisa) from public.fee_rows(p_academy) r where r.state <> 'cancelled' and (p_from is null or r.due_on >= p_from) and (p_to is null or r.due_on <= p_to)), 0)::bigint,
    coalesce((select sum(x.amount_paisa) from public.fee_payments x where x.academy_id = p_academy and x.status = 'approved'
              and (p_from is null or x.paid_on >= p_from) and (p_to is null or x.paid_on <= p_to)), 0)::bigint,
    coalesce((select sum(r.balance_paisa) from public.fee_rows(p_academy) r where r.state in ('due', 'overdue')), 0)::bigint,
    coalesce((select sum(r.balance_paisa) from public.fee_rows(p_academy) r where r.state = 'overdue'), 0)::bigint,
    (select count(distinct r.student_id)::integer from public.fee_rows(p_academy) r where r.state = 'overdue'),
    (select count(*)::integer from public.fee_payments x where x.academy_id = p_academy and x.status = 'pending'),
    coalesce((select sum(x.amount_paisa) from public.fee_payments x where x.academy_id = p_academy and x.status = 'pending'), 0)::bigint;
end $$;

-- Month by month: what fell due and what was collected, for the last p_months months including this one.
create function public.fee_monthly(p_academy uuid, p_months integer default 12)
returns table (month date, billed_paisa bigint, collected_paisa bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_months integer := greatest(1, least(coalesce(p_months, 12), 36));
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select m::date,
         coalesce((select sum(r.net_paisa) from public.fee_rows(p_academy) r where r.state <> 'cancelled' and date_trunc('month', r.due_on) = m), 0)::bigint,
         coalesce((select sum(x.amount_paisa) from public.fee_payments x where x.academy_id = p_academy and x.status = 'approved' and date_trunc('month', x.paid_on) = m), 0)::bigint
  from generate_series(date_trunc('month', public.local_today()::timestamp) - make_interval(months => v_months - 1), date_trunc('month', public.local_today()::timestamp), interval '1 month') m
  order by m;
end $$;

-- Everything a printed receipt needs. The student sees their own; fee staff see the academy's.
create function public.get_receipt(p_payment uuid) returns jsonb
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
    'amount_paisa', p.amount_paisa, 'method', p.method, 'reference', p.reference, 'paid_on', p.paid_on, 'issued_at', p.decided_at,
    'student_name', coalesce(nullif(v_student, ''), 'Student'), 'received_by', nullif(v_by, ''),
    'fee_title', f.title, 'installment_no', f.installment_no, 'installment_of', f.installment_of,
    'fee_net_paisa', f.amount_paisa - f.discount_paisa, 'fee_paid_paisa', v_paid, 'fee_balance_paisa', greatest(f.amount_paisa - f.discount_paisa - v_paid, 0),
    'academy_name', a.name, 'academy_slug', a.slug, 'footer', s.receipt_footer);
end $$;

revoke execute on function
  public.save_fee_settings(uuid, text, text, text),
  public.create_fees(uuid, text, integer, date, uuid[], uuid, uuid, integer, text, integer, integer, text),
  public.update_fee(uuid, text, date, integer, text, text), public.cancel_charge(uuid, uuid, text),
  public.record_fee_payment(uuid, integer, text, text, date, text), public.submit_fee_payment(uuid, integer, text, text, text, date, text),
  public.decide_fee_payment(uuid, boolean, text), public.void_fee_payment(uuid, text),
  public.fee_ledger(uuid, text, uuid, uuid, uuid, date, date, integer, integer), public.my_fees(uuid),
  public.fee_payment_list(uuid, text, date, date, integer, integer), public.fee_summary(uuid, date, date), public.fee_monthly(uuid, integer),
  public.get_receipt(uuid)
from public, anon;
grant execute on function
  public.save_fee_settings(uuid, text, text, text),
  public.create_fees(uuid, text, integer, date, uuid[], uuid, uuid, integer, text, integer, integer, text),
  public.update_fee(uuid, text, date, integer, text, text), public.cancel_charge(uuid, uuid, text),
  public.record_fee_payment(uuid, integer, text, text, date, text), public.submit_fee_payment(uuid, integer, text, text, text, date, text),
  public.decide_fee_payment(uuid, boolean, text), public.void_fee_payment(uuid, text),
  public.fee_ledger(uuid, text, uuid, uuid, uuid, date, date, integer, integer), public.my_fees(uuid),
  public.fee_payment_list(uuid, text, date, date, integer, integer), public.fee_summary(uuid, date, date), public.fee_monthly(uuid, integer),
  public.get_receipt(uuid)
to authenticated;
