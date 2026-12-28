-- Migration 56 for the Ilm Academy Platform: send a visitor's confirmation straight from the request. Run once in the Supabase SQL editor.
-- Run it only after migrations 1 to 55 are applied. It adds ONE function (claim_enquiry_confirmation) that only the website's server can
-- run. Nothing is deleted, no existing row or function changes, and no email is sent by running it.
-- Until it is run, confirmations simply keep waiting for the hourly job, as they do today. After it, the website sends each visitor's
-- confirmation a moment after the request is saved (the hourly job stays as the safety net if that fails).
-- Safe to run twice.

-- ===== 20261228000056_claim_enquiry_confirmation.sql =====
-- Migration 56: send a visitor's confirmation straight from the request.
--
-- Migration 55 queues the "We have your request" email in the outbox, and the hourly notifications job sends whatever is waiting. That
-- meant a visitor could wait up to an hour for the confirmation, and a busy queue could push theirs further back, because the general
-- sender (claim_emails) takes the OLDEST waiting emails first.
--
-- This adds one function, claim_enquiry_confirmation(p_enquiry): the server calls it right after saving a request, and it takes ONLY
-- that request's own confirmation (kind 'enquiry_received', params.enquiry = the request id), marks it 'sending' and returns it in the
-- same shape as claim_emails, so the same sender code can deliver it. It cannot take any other email, cannot take the same one twice
-- (a second call returns nothing, and so does a call while the hourly job is already sending it), and only the server's service role can
-- run it. If the direct send fails, the row is handled by finish_email exactly as before: it goes back in the queue and the hourly job
-- retries it (10 minutes, 1 hour, 6 hours, then given up).
--
-- Nothing else changes. The queue, the trigger from migration 55 and claim_emails are untouched, and the website falls back to the queue
-- by itself if this function is not there yet.

create or replace function public.claim_enquiry_confirmation(p_enquiry uuid)
returns table (id uuid, academy_id uuid, academy_name text, academy_slug text, academy_logo text, academy_color text, academy_contact text, user_id uuid, locale text, to_email text,
               kind text, subject text, body text, params jsonb, link text, attempts integer)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with picked as (
    select o.id from public.email_outbox o
    where o.kind = 'enquiry_received' and o.params ->> 'enquiry' = p_enquiry::text and o.status = 'queued' and o.send_after <= now()
    order by o.created_at limit 1 for update skip locked
  ), marked as (
    update public.email_outbox e set status = 'sending', claimed_at = now(), attempts = e.attempts + 1 from picked p where e.id = p.id returning e.*
  )
  select m.id, m.academy_id, a.name, a.slug, a.logo_url, a.brand_color, a.contact_email, m.user_id, coalesce(pr.preferred_locale, 'en-pk'), m.to_email,
         m.kind, m.subject, m.body, m.params, m.link, m.attempts
  from marked m left join public.academies a on a.id = m.academy_id left join public.profiles pr on pr.id = m.user_id;
end $$;

revoke execute on function public.claim_enquiry_confirmation(uuid) from public, anon, authenticated;
grant execute on function public.claim_enquiry_confirmation(uuid) to service_role;
