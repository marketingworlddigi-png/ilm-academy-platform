-- Migration 57 for the Ilm Academy Platform: Payoneer as a way to pay a fee. Run once in the Supabase SQL editor.
-- Run it only after migrations 1 to 56 are applied. It adds "payoneer" to the allowed payment methods (the table check plus the two
-- functions that record and submit a payment). Nothing is deleted, no existing payment changes, and no permissions change.
-- Until it is run, a family that paid by Payoneer chooses "Other". After it, "Payoneer" is in the list.
-- Safe to run twice.

-- ===== 20261228000057_payoneer_method.sql =====
-- Migration 57: Payoneer as a way to pay a fee.
--
-- Most families paying a Pakistani academy from abroad pay by Payoneer or by an international bank transfer. The fee screens already
-- knew bank transfer, PayPal, Wise, Zelle, Interac and card, but not Payoneer, so a family that paid by Payoneer had to choose "Other".
-- This adds "payoneer" to the list of ways a payment can be recorded or submitted.
--
-- It changes the allowed list in three places and nothing else: the table check on fee_payments.method, and the two functions that
-- record a payment (record_fee_payment, for the academy) and submit one (submit_fee_payment, for a student). Both functions are copied
-- unchanged from migration 51 apart from the one word added to the list. No row is touched, nothing is deleted, and the functions keep
-- the permissions they already have. Payments already saved as "other" stay as they are.
--
-- Safe to run twice.

alter table public.fee_payments drop constraint if exists fee_payments_method_check;
alter table public.fee_payments add constraint fee_payments_method_check
  check (method in ('cash', 'bank_transfer', 'payoneer', 'jazzcash', 'easypaisa', 'card', 'paypal', 'wise', 'zelle', 'interac', 'other'));

create or replace function public.record_fee_payment(p_fee uuid, p_amount_paisa integer, p_method text, p_reference text default null, p_paid_on date default null, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare f public.student_fees%rowtype; v_paid bigint; v_ref text := nullif(trim(coalesce(p_reference, '')), ''); v_on date := coalesce(p_paid_on, public.local_today()); v_id uuid; v_receipt text;
begin
  select * into f from public.student_fees where id = p_fee for update;
  if not found or not (public.is_super_admin() or public.has_scope(f.academy_id, 'fees')) then raise exception 'Fee not found' using errcode = 'P0002'; end if;
  if f.cancelled_at is not null then raise exception 'This fee was cancelled' using errcode = '55000'; end if;
  if p_method not in ('cash', 'bank_transfer', 'payoneer', 'jazzcash', 'easypaisa', 'card', 'paypal', 'wise', 'zelle', 'interac', 'other') then raise exception 'Choose how it was paid' using errcode = '22023'; end if;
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

create or replace function public.submit_fee_payment(p_fee uuid, p_amount_paisa integer, p_method text, p_reference text, p_proof_path text, p_paid_on date default null, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare f public.student_fees%rowtype; v_paid bigint; v_pending bigint; v_ref text := nullif(trim(coalesce(p_reference, '')), ''); v_on date := coalesce(p_paid_on, public.local_today()); v_id uuid; v_prefix text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into f from public.student_fees where id = p_fee for update;
  if not found or f.student_id <> auth.uid() then raise exception 'Fee not found' using errcode = 'P0002'; end if;
  if f.cancelled_at is not null then raise exception 'This fee was cancelled' using errcode = '55000'; end if;
  if not public.is_academy_student(f.academy_id) then raise exception 'Your account at this academy is not active' using errcode = '42501'; end if;
  if p_method not in ('bank_transfer', 'payoneer', 'jazzcash', 'easypaisa', 'card', 'paypal', 'wise', 'zelle', 'interac', 'other') then raise exception 'Choose how you paid. Cash is recorded by the academy.' using errcode = '22023'; end if;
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
