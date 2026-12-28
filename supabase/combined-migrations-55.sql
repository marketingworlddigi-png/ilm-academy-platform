-- Migration 55 for the Ilm Academy Platform: a confirmation email to the person who sent a request. Run once in the Supabase SQL editor.
-- Run it only after migrations 1 to 54 are applied. It adds one function and one trigger on the requests table. Nothing is deleted and
-- no existing row or function changes.
-- On its own it sends nothing: it only queues a short "We have your request" email for the address the visitor typed. The email goes out
-- once the website has an email provider key (RESEND_API_KEY, EMAIL_FROM and SUPABASE_SECRET_KEY set as Worker secrets); until then the
-- emails wait in the queue, and any older than two days are dropped instead of being sent late.
-- Safe to run twice.

-- ===== 20261225000055_enquiry_confirmation.sql =====
-- Migration 55: a confirmation email to the person who sent a request.
--
-- When someone fills the free-trial form, the enroll-now form, the contact form or an academy's own question form and gives an email
-- address, the database now queues one short email to THAT address: "We have your request". It goes through the same outbox and the same
-- mailer as every other email (migration 34), so nothing is sent until the platform has an email provider key; until then the rows simply
-- wait (and a confirmation older than two days is dropped instead of being sent late).
--
-- What the email says is deliberately narrow, because anyone on the internet can type any address into a public form:
--   * the greeting uses the name only when it looks like a plain name (letters, spaces, dot, apostrophe, hyphen), otherwise no name;
--   * for a trial or enrollment request it repeats only four fixed answers (Wants, Time zone, Days, Times), with every character that
--     could make a link or an address removed and each line cut short;
--   * the free-text note and a contact-form message are never copied into the email.
-- Staff are unaffected: they still get the in-app notice from submit_enquiry, and no email.
-- A failure here never blocks the request itself: the whole block is wrapped, so at worst no confirmation is queued.

create or replace function public.queue_enquiry_confirmation() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_academy text;
  v_first text;
  v_subject text;
  v_intro text;
  v_greeting text;
  v_body text;
  v_details text := '';
  v_label text;
  v_line text;
  v_kind text := 'question';
begin
  if new.email is null then return new; end if;
  begin
    select name into v_academy from public.academies where id = new.academy_id;
    v_first := btrim(split_part(btrim(new.message), E'\n', 1));
    if v_first = 'FREE TRIAL REQUEST' then v_kind := 'trial';
    elsif v_first = 'ENROLLMENT REQUEST' then v_kind := 'enroll';
    end if;

    v_greeting := case when new.full_name ~ '^[[:alpha:]][[:alpha:] .''-]{1,59}$' then 'Assalamu alaikum ' || btrim(new.full_name) || ',' else 'Assalamu alaikum,' end;
    v_subject := case v_kind
      when 'trial' then 'We have your free trial request'
      when 'enroll' then 'We have your enrollment request'
      else 'We have your message' end;
    v_intro := case v_kind
      when 'trial' then 'Thank you for asking about a free trial lesson with ' || coalesce(v_academy, 'us') || '. We have your request and will reply by email, or by phone if you gave a number, to arrange a time that suits you.'
      when 'enroll' then 'Thank you for choosing ' || coalesce(v_academy, 'us') || '. We have your enrollment request and will reply by email, or by phone if you gave a number, with the plan, the fee in your currency and the first class times.'
      else 'Thank you for contacting ' || coalesce(v_academy, 'us') || '. We have your message and will reply by email, or by phone if you gave a number.' end;
    v_body := v_greeting || E'\n\n' || v_intro;

    if v_kind in ('trial', 'enroll') then
      foreach v_label in array array['Wants', 'Time zone', 'Days', 'Times'] loop
        v_line := substring(new.message from '(?n)^' || v_label || ': (.*)$');
        v_line := btrim(left(btrim(regexp_replace(coalesce(v_line, ''), '[^[:alnum:] ,;()&''-]', '', 'g')), 100));
        if v_line <> '' and char_length(v_body) + char_length(v_details) + char_length(v_label) + char_length(v_line) + 4 <= 600 - char_length(E'\n\nWhat you told us:') then
          v_details := v_details || E'\n' || v_label || ': ' || v_line;
        end if;
      end loop;
      if v_details <> '' then v_body := v_body || E'\n\nWhat you told us:' || v_details; end if;
    end if;

    insert into public.email_outbox (academy_id, user_id, to_email, kind, subject, body, params)
    values (new.academy_id, null, new.email, 'enquiry_received', v_subject, left(v_body, 600),
            jsonb_build_object('enquiry', new.id, 'asked', v_kind, 'expires_at', now() + interval '2 days'));
  exception when others then
    null;
  end;
  return new;
end $$;

revoke all on function public.queue_enquiry_confirmation() from public, anon, authenticated;

drop trigger if exists enquiries_confirmation on public.enquiries;
create trigger enquiries_confirmation after insert on public.enquiries
  for each row execute function public.queue_enquiry_confirmation();
