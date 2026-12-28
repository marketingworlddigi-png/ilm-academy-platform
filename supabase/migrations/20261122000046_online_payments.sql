-- Migration 46: online payments.
-- A student pays a fee through a payment gateway instead of sending a screenshot. The money goes straight to the academy's own gateway
-- account (the platform never holds student fees and takes no cut). When the gateway confirms, the payment is approved on its own,
-- a receipt number is issued, and the student is told, exactly as if the academy had approved a proof.
--
-- How it fits together:
--   * An academy turns online payment on in `academy_gateways` (owner or platform admin only, because it decides where fees are collected).
--   * A student starts a payment: `start_online_payment` records a *payment intent* with the amount the database works out. The browser
--     never chooses the price or the destination.
--   * The gateway tells the platform what happened with a signed message (a webhook). The route checks the signature, then calls
--     `apply_gateway_event`, which only the server can run. It is safe to repeat: every gateway event ID is stored and applied once.
--   * If the money arrived but cannot be applied (the amount differs, the fee was cancelled or paid by cash meanwhile), nothing is guessed:
--     the intent goes to "review" and the fee staff are told.
--   * A refund reported by the gateway voids the payment, so the fee shows what is really still owed. The refund itself is made in the
--     gateway's own dashboard.
-- No card number, wallet PIN or bank login is ever sent to or stored by this platform. The gateway's hosted page collects them.

-- A payment taken by the gateway is its own kind of source (the academy did not record it; the student did not send a proof).
alter table public.fee_payments drop constraint fee_payments_source_check;
alter table public.fee_payments add constraint fee_payments_source_check check (source in ('academy', 'student', 'gateway'));

-- ------------------------------------------------------------------------------------------------------------------ tables
-- One row per academy. Clients cannot read it at all (the signing secret lives here); the staff page reads it through get_gateway.
create table public.academy_gateways (
  academy_id uuid primary key references public.academies (id) on delete cascade,
  provider text not null check (provider in ('sandbox')),   -- a real gateway is added to this list when its adapter ships
  enabled boolean not null default false,
  mode text not null default 'test' check (mode in ('test', 'live')),
  merchant_ref text check (merchant_ref is null or char_length(merchant_ref) between 1 and 80),   -- the academy's shop or merchant ID; not a secret
  webhook_secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (provider <> 'sandbox' or mode = 'test')
);
create trigger academy_gateways_touch before update on public.academy_gateways for each row execute function public.touch_updated_at();

create table public.payment_intents (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  fee_id uuid not null references public.student_fees (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  amount_paisa integer not null check (amount_paisa between 100 and 500000000),
  provider text not null,
  mode text not null check (mode in ('test', 'live')),
  -- created: made, not yet sent to the gateway. redirected: the student was sent to pay. paid: confirmed and applied to the fee.
  -- failed: the gateway said it did not go through. expired: replaced by a newer attempt. review: money arrived but could not be applied.
  -- resolved: staff dealt with a review. refunded: the gateway returned the money.
  status text not null default 'created' check (status in ('created', 'redirected', 'paid', 'failed', 'expired', 'review', 'resolved', 'refunded')),
  provider_ref text check (provider_ref is null or char_length(provider_ref) between 3 and 120),
  payment_id uuid references public.fee_payments (id) on delete set null,
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payment_intents_fee_idx on public.payment_intents (fee_id, status);
create index payment_intents_student_idx on public.payment_intents (student_id, created_at desc);
create index payment_intents_academy_idx on public.payment_intents (academy_id, status, created_at desc);
create trigger payment_intents_touch before update on public.payment_intents for each row execute function public.touch_updated_at();

-- Every message the gateway sent, once. A message that arrives twice (gateways retry) is recognised and ignored the second time.
create table public.payment_events (
  id bigint generated always as identity primary key,
  academy_id uuid not null references public.academies (id) on delete cascade,
  provider text not null,
  event_id text not null check (char_length(event_id) between 3 and 120),
  intent_id uuid references public.payment_intents (id) on delete set null,
  type text not null check (type in ('paid', 'failed', 'refunded')),
  outcome text not null,
  received_at timestamptz not null default now(),
  unique (academy_id, provider, event_id)
);

alter table public.academy_gateways enable row level security;
alter table public.payment_intents enable row level security;
alter table public.payment_events enable row level security;

create policy payment_intents_read on public.payment_intents for select to authenticated
  using (student_id = auth.uid() or public.is_super_admin() or public.has_scope(academy_id, 'fees'));

revoke all on public.academy_gateways, public.payment_intents, public.payment_events from anon, authenticated;
grant select on public.payment_intents to authenticated;

-- ---------------------------------------------------------------------------------------------------------- the academy's setup
-- What the staff page shows. Never the secret.
create function public.get_gateway(p_academy uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g public.academy_gateways%rowtype;
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into g from public.academy_gateways where academy_id = p_academy;
  if not found then return null; end if;
  return jsonb_build_object('provider', g.provider, 'enabled', g.enabled, 'mode', g.mode, 'merchant_ref', g.merchant_ref);
end $$;

-- Only the owner (or a platform admin) decides where an academy's fees are collected.
create function public.save_gateway(p_academy uuid, p_provider text, p_enabled boolean, p_mode text default 'test', p_merchant_ref text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_ref text := nullif(trim(coalesce(p_merchant_ref, '')), ''); v_mode text := coalesce(p_mode, 'test');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_academy_role(p_academy, array['academy_owner']::public.membership_role[])) then
    raise exception 'Only the academy owner can change online payment' using errcode = '42501';
  end if;
  if p_provider is null or p_provider not in ('sandbox') then raise exception 'Choose a payment gateway' using errcode = '22023'; end if;
  if p_enabled is null then raise exception 'Choose whether online payment is on' using errcode = '22023'; end if;
  if v_mode not in ('test', 'live') then raise exception 'Choose test or live mode' using errcode = '22023'; end if;
  if p_provider = 'sandbox' and v_mode <> 'test' then raise exception 'The test gateway only runs in test mode' using errcode = '22023'; end if;
  if v_ref is not null and char_length(v_ref) > 80 then raise exception 'Keep the merchant ID under 80 characters' using errcode = '22023'; end if;
  insert into public.academy_gateways (academy_id, provider, enabled, mode, merchant_ref) values (p_academy, p_provider, p_enabled, v_mode, v_ref)
  on conflict (academy_id) do update set provider = excluded.provider, enabled = excluded.enabled, mode = excluded.mode, merchant_ref = excluded.merchant_ref;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'gateway.saved', 'academy_gateway', p_academy::text, jsonb_build_object('provider', p_provider, 'enabled', p_enabled, 'mode', v_mode));
end $$;

-- Is online payment on for this academy? A student (or the academy's fee staff) may ask. Nothing about the account is revealed.
create function public.online_payment_status(p_academy uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g public.academy_gateways%rowtype;
begin
  if not (public.is_super_admin() or public.is_academy_student(p_academy) or public.has_scope(p_academy, 'fees')) then return null; end if;
  select * into g from public.academy_gateways where academy_id = p_academy and enabled;
  if not found then return null; end if;
  return jsonb_build_object('provider', g.provider, 'mode', g.mode);
end $$;

-- ---------------------------------------------------------------------------------------------------------- the student pays
-- Start a payment. The amount can be the whole balance or part of it, never more than is still owed after what is already waiting.
create function public.start_online_payment(p_fee uuid, p_amount_paisa integer) returns jsonb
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
  if p_amount_paisa is null or p_amount_paisa < 100 then raise exception 'Enter the amount you want to pay (at least Rs 1)' using errcode = '22023'; end if;
  select coalesce(sum(amount_paisa) filter (where status = 'approved'), 0), coalesce(sum(amount_paisa) filter (where status = 'pending'), 0)
    into v_paid, v_pending from public.fee_payments where fee_id = p_fee;
  v_left := f.amount_paisa - f.discount_paisa - v_paid - v_pending;
  if v_left <= 0 then raise exception 'There is nothing left to pay on this fee' using errcode = '55000'; end if;
  if p_amount_paisa > v_left then raise exception 'Only Rs % is still to pay on this fee', (v_left / 100) using errcode = '22023'; end if;
  if (select count(*) from public.payment_intents where student_id = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Too many payment attempts. Please wait a little and try again.' using errcode = '55000';
  end if;
  -- A new attempt replaces any earlier one for this fee that was never finished.
  update public.payment_intents set status = 'expired' where fee_id = p_fee and status in ('created', 'redirected');
  insert into public.payment_intents (academy_id, fee_id, student_id, amount_paisa, provider, mode)
  values (f.academy_id, p_fee, auth.uid(), p_amount_paisa, g.provider, g.mode) returning id into v_id;
  return jsonb_build_object('intent_id', v_id, 'academy_id', f.academy_id, 'provider', g.provider, 'mode', g.mode, 'amount_paisa', p_amount_paisa, 'fee_title', f.title);
end $$;

-- The server sends the student to the gateway and notes the gateway's own reference for the attempt.
create function public.mark_intent_redirected(p_intent uuid, p_ref text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_ref text := nullif(trim(coalesce(p_ref, '')), '');
begin
  if v_ref is not null and char_length(v_ref) not between 3 and 120 then v_ref := null; end if;
  update public.payment_intents set status = 'redirected', provider_ref = coalesce(v_ref, provider_ref) where id = p_intent and status = 'created';
end $$;

-- ------------------------------------------------------------------------------------------------------------- the gateway tells us
-- Apply one verified message from the gateway. Only the server may call this, and only after it has checked the signature.
-- p_type: paid (money arrived), failed (it did not go through), refunded (money was returned).
create function public.apply_gateway_event(
  p_academy uuid, p_provider text, p_event_id text, p_type text, p_intent uuid, p_amount_paisa integer default null,
  p_reference text default null, p_method text default null, p_reason text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  i public.payment_intents%rowtype; f public.student_fees%rowtype; v_event bigint; v_outcome text; v_paid bigint; v_pay uuid; v_slug text; v_title text;
  v_ref text := nullif(trim(coalesce(p_reference, '')), ''); v_method text; v_note text; v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if p_type is null or p_type not in ('paid', 'failed', 'refunded') then raise exception 'Unknown event type' using errcode = '22023'; end if;
  if p_event_id is null or char_length(p_event_id) not between 3 and 120 then raise exception 'The event needs an ID of 3 to 120 characters' using errcode = '22023'; end if;
  if p_provider is null or p_provider = '' then raise exception 'The event needs a provider' using errcode = '22023'; end if;
  if not exists (select 1 from public.academies where id = p_academy) then raise exception 'Academy not found' using errcode = 'P0002'; end if;

  insert into public.payment_events (academy_id, provider, event_id, type, outcome) values (p_academy, p_provider, p_event_id, p_type, 'received')
  on conflict (academy_id, provider, event_id) do nothing returning id into v_event;
  if v_event is null then return jsonb_build_object('outcome', 'duplicate'); end if;

  select * into i from public.payment_intents where id = p_intent and academy_id = p_academy for update;
  if not found then
    update public.payment_events set outcome = 'unknown_intent' where id = v_event;
    return jsonb_build_object('outcome', 'unknown_intent');
  end if;
  select slug into v_slug from public.academies where id = p_academy;
  select title into v_title from public.student_fees where id = i.fee_id;

  if i.provider <> p_provider then
    v_outcome := 'provider_mismatch';
  elsif p_type = 'paid' then
    if i.status in ('paid', 'refunded', 'resolved') then
      v_outcome := 'already_applied';
    elsif p_amount_paisa is distinct from i.amount_paisa then
      v_note := 'The gateway reported ' || coalesce(public.fmt_rs(p_amount_paisa), 'no amount') || ' but ' || public.fmt_rs(i.amount_paisa) || ' was asked for. Check the gateway dashboard.';
      update public.payment_intents set status = 'review', note = left(v_note, 300) where id = i.id;
      v_outcome := 'amount_mismatch';
    else
      select * into f from public.student_fees where id = i.fee_id for update;
      select coalesce(sum(amount_paisa), 0) into v_paid from public.fee_payments where fee_id = i.fee_id and status = 'approved';
      v_ref := case when v_ref is not null and char_length(v_ref) between 3 and 64 then v_ref else 'ONL-' || upper(substr(replace(i.id::text, '-', ''), 1, 12)) end;
      v_method := case when p_method in ('jazzcash', 'easypaisa', 'card', 'bank_transfer') then p_method else 'other' end;
      if f.cancelled_at is not null then
        v_note := 'The money arrived, but the fee had been cancelled. Refund the student in the gateway dashboard.';
      elsif i.amount_paisa > f.amount_paisa - f.discount_paisa - v_paid then
        v_note := 'The money arrived, but the fee had already been paid or reduced. Refund the student in the gateway dashboard.';
      elsif exists (select 1 from public.fee_payments where academy_id = p_academy and lower(reference) = lower(v_ref) and status in ('pending', 'approved')) then
        v_note := 'The money arrived, but that reference was already recorded on another payment. Check the gateway dashboard.';
      end if;
      if v_note is not null then
        update public.payment_intents set status = 'review', note = v_note where id = i.id;
        v_outcome := 'review';
      else
        insert into public.fee_payments (academy_id, fee_id, student_id, amount_paisa, method, reference, paid_on, status, source, note, receipt_no, decided_at)
        values (p_academy, i.fee_id, i.student_id, i.amount_paisa, v_method, v_ref, public.local_today(), 'approved', 'gateway',
                case when i.mode = 'test' then 'Test payment through the sandbox gateway. No money moved.' else 'Paid online' end,
                public.allocate_receipt(p_academy), now())
        returning id into v_pay;
        update public.payment_intents set status = 'paid', payment_id = v_pay, note = null where id = i.id;
        insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
        values (null, p_academy, 'payment_intent.paid', 'payment_intent', i.id::text, jsonb_build_object('amount_paisa', i.amount_paisa, 'provider', p_provider, 'mode', i.mode, 'payment', v_pay));
        v_outcome := 'paid';
      end if;
    end if;
  elsif p_type = 'failed' then
    if i.status in ('created', 'redirected', 'expired') then
      update public.payment_intents set status = 'failed', note = left(coalesce(v_reason, 'The payment was not completed'), 300) where id = i.id;
      v_outcome := 'failed';
    else
      v_outcome := 'ignored';
    end if;
  else
    -- refunded
    if i.status = 'paid' and i.payment_id is not null then
      update public.fee_payments set status = 'voided', reject_reason = 'Refunded through the payment gateway', decided_at = now() where id = i.payment_id and status = 'approved';
      update public.payment_intents set status = 'refunded', note = 'Refunded through the payment gateway' where id = i.id;
      insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
      values (null, p_academy, 'payment_intent.refunded', 'payment_intent', i.id::text, jsonb_build_object('amount_paisa', i.amount_paisa, 'provider', p_provider, 'payment', i.payment_id));
      v_outcome := 'refunded';
    else
      v_outcome := 'ignored';
    end if;
  end if;

  if v_outcome in ('review', 'amount_mismatch') then
    perform public.notify_users(p_academy, public.scope_holders(p_academy, 'fees'), 'general', 'An online payment needs your attention',
      coalesce(v_note, '') || ' (' || coalesce(v_title, 'a fee') || ')', jsonb_build_object('title', v_title), '/academy/' || v_slug || '/fees/online', 'intent-review:' || i.id, false);
  elsif v_outcome = 'refunded' then
    perform public.notify_users(p_academy, public.scope_holders(p_academy, 'fees'), 'general', 'An online payment was refunded: ' || public.fmt_rs(i.amount_paisa),
      coalesce(v_title, 'a fee'), jsonb_build_object('title', v_title), '/academy/' || v_slug || '/fees/online', 'intent-refunded:' || i.id, false);
  end if;

  update public.payment_events set intent_id = i.id, outcome = v_outcome where id = v_event;
  return jsonb_build_object('outcome', v_outcome, 'intent', i.id, 'payment', v_pay);
end $$;

-- ---------------------------------------------------------------------------------------------------------------- staff reading
create function public.list_payment_intents(p_academy uuid, p_status text default null, p_limit integer default 100)
returns table (id uuid, student_id uuid, student_name text, fee_id uuid, fee_title text, amount_paisa integer, provider text, mode text, status text, note text,
               payment_id uuid, receipt_no text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'fees')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('created', 'redirected', 'paid', 'failed', 'expired', 'review', 'resolved', 'refunded') then
    raise exception 'Unknown status' using errcode = '22023';
  end if;
  return query
    select i.id, i.student_id, coalesce(nullif(pr.full_name, ''), 'Student'), i.fee_id, f.title, i.amount_paisa, i.provider, i.mode, i.status, i.note, i.payment_id, p.receipt_no, i.created_at
    from public.payment_intents i
    join public.student_fees f on f.id = i.fee_id
    left join public.profiles pr on pr.id = i.student_id
    left join public.fee_payments p on p.id = i.payment_id
    where i.academy_id = p_academy and (p_status is null or i.status = p_status)
    order by (i.status = 'review') desc, i.created_at desc
    limit greatest(least(coalesce(p_limit, 100), 500), 1);
end $$;

-- Staff dealt with a payment that needed review (refunded it in the gateway, or recorded it by hand).
create function public.resolve_payment_review(p_intent uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.payment_intents%rowtype; v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  select * into i from public.payment_intents where id = p_intent for update;
  if not found or not (public.is_super_admin() or public.has_scope(i.academy_id, 'fees')) then raise exception 'Payment not found' using errcode = 'P0002'; end if;
  if i.status <> 'review' then raise exception 'This payment is not waiting for review' using errcode = '55000'; end if;
  if v_note is null or char_length(v_note) not between 3 and 300 then raise exception 'Say what you did about it (3 to 300 characters)' using errcode = '22023'; end if;
  update public.payment_intents set status = 'resolved', note = v_note where id = p_intent;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), i.academy_id, 'payment_intent.resolved', 'payment_intent', p_intent::text, jsonb_build_object('amount_paisa', i.amount_paisa, 'note', v_note));
end $$;

-- --------------------------------------------------------------------------------------------------------------------- grants
revoke execute on function
  public.get_gateway(uuid), public.save_gateway(uuid, text, boolean, text, text), public.online_payment_status(uuid), public.start_online_payment(uuid, integer),
  public.mark_intent_redirected(uuid, text),
  public.apply_gateway_event(uuid, text, text, text, uuid, integer, text, text, text),
  public.list_payment_intents(uuid, text, integer), public.resolve_payment_review(uuid, text)
from public, anon, authenticated;
grant execute on function
  public.get_gateway(uuid), public.save_gateway(uuid, text, boolean, text, text), public.online_payment_status(uuid), public.start_online_payment(uuid, integer),
  public.list_payment_intents(uuid, text, integer), public.resolve_payment_review(uuid, text)
to authenticated;
grant execute on function public.mark_intent_redirected(uuid, text), public.apply_gateway_event(uuid, text, text, text, uuid, integer, text, text, text) to service_role;
grant select on public.academy_gateways, public.payment_intents, public.payment_events to service_role;
