-- Migration 47: tidy up old online-payment attempts.
--
-- Every time a student opens a payment page an attempt (payment_intents) is written, and every gateway message is logged once
-- (payment_events). Most attempts are abandoned. Left alone they pile up, and an attempt that was never finished keeps showing
-- as "Waiting for the gateway" on the academy's Online payments list for ever (the student's own page already stops calling it
-- waiting after two hours), pushing real payments out of that list's 100-row view. This adds one function that a daily job calls.
--
-- What it does, in order:
--   1. An attempt that was started or sent to the gateway more than 3 days ago and never finished is marked "expired".
--      A late message from the gateway is still accepted afterwards (apply_gateway_event takes expired attempts), so a student who
--      paid after a long delay is not lost.
--   2. A failed or expired attempt that never produced a payment is deleted once it is 90 days old.
--   3. A logged gateway message is deleted once it is 180 days old, unless its attempt is still waiting for staff to review it.
--
-- What it never touches: attempts that are paid, in review, resolved or refunded (those are the money record), and any attempt that is
-- linked to a payment. Deleting a logged message is safe against replays: the webhook signature is only valid for 5 minutes, and a
-- repeated "paid" message for an attempt that is already paid is ignored by status anyway.
--
-- Safe to run twice. Only the server (service role) can call it.

create or replace function public.tidy_payment_attempts() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a integer; b integer; c integer;
begin
  with d as (
    update public.payment_intents set status = 'expired'
    where status in ('created', 'redirected') and created_at < now() - interval '3 days'
    returning 1
  ) select count(*) into a from d;

  with d as (
    delete from public.payment_intents
    where status in ('failed', 'expired') and payment_id is null and created_at < now() - interval '90 days'
    returning 1
  ) select count(*) into b from d;

  with d as (
    delete from public.payment_events e
    where e.received_at < now() - interval '180 days'
      and not exists (select 1 from public.payment_intents i where i.id = e.intent_id and i.status = 'review')
    returning 1
  ) select count(*) into c from d;

  return jsonb_build_object('expired', a, 'attempts_removed', b, 'messages_removed', c);
end $$;

revoke execute on function public.tidy_payment_attempts() from public, anon, authenticated;
grant execute on function public.tidy_payment_attempts() to service_role;
