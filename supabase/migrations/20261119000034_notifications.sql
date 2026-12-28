-- Migration 34: notifications and the email queue. Students and staff get an in-app inbox, and the same messages can go out by email
-- under the academy's own name: announcements, class reminders and cancellations, new fees, fee reminders, payment decisions and
-- admission decisions.
--
-- How it works: database events (a new announcement, a payment approved, an admission decided) call notify_users(), which writes the
-- inbox row and, when the person has not switched email off, queues an email in email_outbox. A small server job reads the queue
-- (claim_emails), sends through the email provider, and reports back (finish_email). Reminder jobs (queue_class_reminders,
-- queue_fee_reminders) are meant for a scheduler and can only be run with the service key.
--
-- Messages carry a kind and a few parameters so the app can show them in English, Urdu or Arabic; an English title and body are stored
-- as well, for old clients, plain emails and anything the academy wrote itself (an announcement is shown exactly as written).
-- Clients can only read their own inbox. Everything else goes through functions.

-- Whole rupees without a decimal, otherwise two places: Rs 1,500 or Rs 1,500.50. Used in the English fallback text.
create function public.fmt_rs(p_paisa bigint) returns text language sql immutable set search_path = '' as $$
  select 'Rs ' || case when p_paisa % 100 = 0 then to_char(p_paisa / 100, 'FM999,999,999,990') else to_char(p_paisa / 100.0, 'FM999,999,999,990.00') end;
$$;

alter table public.academy_announcements add column send_email boolean not null default false;
alter table public.class_sessions add column reminder_sent_at timestamptz;

-- A class that moves must be reminded about again.
create function public.class_sessions_reset_reminder() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.starts_at is distinct from old.starts_at then new.reminder_sent_at := null; end if;
  return new;
end $$;
create trigger class_sessions_reset_reminder before update of starts_at on public.class_sessions for each row execute function public.class_sessions_reset_reminder();

-- ----------------------------------------------------------------------------------------------------------------- tables
create table public.notification_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger notification_prefs_touch before update on public.notification_prefs for each row execute function public.touch_updated_at();

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid references public.academies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('announcement', 'class_reminder', 'class_cancelled', 'batch_added', 'fee_new', 'fee_due', 'fee_overdue', 'payment_received',
                                     'payment_rejected', 'payment_voided', 'payment_submitted', 'admission_new', 'admission_decision', 'general')),
  title text not null check (char_length(title) between 2 and 200),
  body text check (body is null or char_length(body) <= 600),
  params jsonb not null default '{}'::jsonb check (jsonb_typeof(params) = 'object'),
  link text check (link is null or (link ~ '^/[A-Za-z0-9]' and char_length(link) <= 300 and link !~ '[\s\\]')),
  dedupe_key text check (dedupe_key is null or char_length(dedupe_key) <= 160),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
create unique index notifications_dedupe_idx on public.notifications (user_id, dedupe_key) where dedupe_key is not null;

create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid references public.academies (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  to_email text not null check (char_length(to_email) <= 254),
  kind text not null,
  subject text not null check (char_length(subject) <= 200),
  body text check (body is null or char_length(body) <= 600),
  params jsonb not null default '{}'::jsonb,
  link text,
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed')),
  attempts integer not null default 0,
  last_error text check (last_error is null or char_length(last_error) <= 500),
  send_after timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index email_outbox_queue_idx on public.email_outbox (send_after) where status in ('queued', 'sending');
create index email_outbox_academy_idx on public.email_outbox (academy_id, created_at desc);

alter table public.notification_prefs enable row level security;
alter table public.notifications enable row level security;
alter table public.email_outbox enable row level security;

create policy notification_prefs_read on public.notification_prefs for select to authenticated using (user_id = auth.uid());
create policy notifications_read on public.notifications for select to authenticated using (user_id = auth.uid());

revoke all on public.notification_prefs, public.notifications, public.email_outbox from anon, authenticated;
grant select on public.notification_prefs, public.notifications to authenticated;

-- ------------------------------------------------------------------------------------------------------- internal helpers
-- The people who may use an area of the dashboard: the owner, full administrators, and helpers given that scope.
create function public.scope_holders(p_academy uuid, p_scope text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct m.user_id), '{}'::uuid[]) from public.memberships m
  where m.academy_id = p_academy and m.status = 'active'
    and (m.role = 'academy_owner' or (m.role = 'academy_admin' and (m.scopes is null or p_scope = any (m.scopes))));
$$;

-- Write an inbox row for each person (skipping any who already have this dedupe key) and queue an email for those who want one.
-- Returns how many were newly notified.
create function public.notify_users(
  p_academy uuid, p_users uuid[], p_kind text, p_title text, p_body text default null, p_params jsonb default '{}'::jsonb, p_link text default null,
  p_dedupe text default null, p_email boolean default true
) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if p_users is null or cardinality(p_users) = 0 then return 0; end if;
  with fresh as (
    insert into public.notifications (academy_id, user_id, kind, title, body, params, link, dedupe_key)
    select p_academy, u, p_kind, left(p_title, 200), left(p_body, 600), coalesce(p_params, '{}'::jsonb), p_link, p_dedupe
    from (select distinct unnest(p_users) as u) x
    where exists (select 1 from auth.users au where au.id = x.u)
    on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing
    returning user_id
  ), queued as (
    insert into public.email_outbox (academy_id, user_id, to_email, kind, subject, body, params, link)
    select p_academy, f.user_id, au.email, p_kind, left(p_title, 200), left(p_body, 600), coalesce(p_params, '{}'::jsonb), p_link
    from fresh f
    join auth.users au on au.id = f.user_id
    left join public.notification_prefs np on np.user_id = f.user_id
    where p_email and au.email is not null and coalesce(np.email_enabled, true)
    returning 1
  )
  select count(*) into v_count from fresh;
  return v_count;
end $$;

revoke all on function public.fmt_rs(bigint), public.scope_holders(uuid, text), public.class_sessions_reset_reminder() from public, anon, authenticated;
revoke all on function public.notify_users(uuid, uuid[], text, text, text, jsonb, text, text, boolean) from public, anon, authenticated;
grant execute on function public.fmt_rs(bigint) to authenticated;

-- -------------------------------------------------------------------------------------------------------- event triggers
-- A new announcement reaches the students (and teachers) it is written for. Email only when the author ticked the box.
create function public.notify_announcement() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_users uuid[]; v_name text; v_course text;
begin
  select name into v_name from public.academies where id = new.academy_id;
  if new.course_id is null then
    select coalesce(array_agg(distinct m.user_id), '{}') into v_users from public.memberships m
      where m.academy_id = new.academy_id and m.status = 'active' and m.role in ('student', 'instructor');
  else
    select title into v_course from public.courses where id = new.course_id;
    select coalesce(array_agg(distinct e.user_id), '{}') into v_users from public.enrollments e
      where e.course_id = new.course_id and e.status = 'active';
  end if;
  v_users := array_remove(v_users, new.created_by);
  perform public.notify_users(new.academy_id, v_users, 'announcement', new.title, left(new.body, 300),
    jsonb_build_object('academy', v_name, 'course', v_course), '/learn/notifications', 'announcement:' || new.id, new.send_email);
  return new;
end $$;
create trigger academy_announcements_notify after insert on public.academy_announcements for each row execute function public.notify_announcement();

-- A student is added to a batch.
create function public.notify_batch_added() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_batch text;
begin
  if new.status <> 'active' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'active' then return new; end if;
  select name into v_batch from public.academy_batches where id = new.batch_id;
  perform public.notify_users(new.academy_id, array[new.student_id], 'batch_added', 'You were added to ' || v_batch, null,
    jsonb_build_object('batch', v_batch), '/learn/classes', 'batch-added:' || new.batch_id || ':' || new.student_id || ':' || to_char(now(), 'YYYYMMDD'), true);
  return new;
end $$;
create trigger batch_students_notify after insert or update of status on public.batch_students for each row execute function public.notify_batch_added();

-- A class is cancelled.
create function public.notify_class_cancelled() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_batch public.academy_batches%rowtype; v_users uuid[];
begin
  if new.status <> 'cancelled' or old.status = 'cancelled' then return new; end if;
  select * into v_batch from public.academy_batches where id = new.batch_id;
  select coalesce(array_agg(bs.student_id), '{}') into v_users from public.batch_students bs where bs.batch_id = new.batch_id and bs.status = 'active';
  perform public.notify_users(new.academy_id, v_users, 'class_cancelled', 'Class cancelled: ' || new.title,
    to_char(new.starts_at at time zone 'Asia/Karachi', 'FMDy, FMDD Mon, FMHH12:MI AM') || ' (' || v_batch.name || ')',
    jsonb_build_object('batch', v_batch.name, 'title', new.title, 'starts_at', new.starts_at), '/learn/classes', 'class-cancelled:' || new.id, true);
  return new;
end $$;
create trigger class_sessions_notify_cancel after update of status on public.class_sessions for each row execute function public.notify_class_cancelled();

-- A fee is charged: tell the student once per charge (the first instalment carries the message).
create function public.notify_fee_new() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_users(new.academy_id, array[new.student_id], 'fee_new', 'New fee: ' || new.title,
    public.fmt_rs(new.amount_paisa - new.discount_paisa) || ' due ' || to_char(new.due_on, 'FMDD Mon YYYY') ||
      case when new.installment_of > 1 then ' (' || new.installment_of || ' instalments)' else '' end,
    jsonb_build_object('title', new.title, 'amount_paisa', new.amount_paisa - new.discount_paisa, 'due_on', new.due_on, 'installments', new.installment_of),
    '/learn/fees', 'fee-new:' || new.charge_id || ':' || new.student_id, true);
  return new;
end $$;
create trigger student_fees_notify after insert on public.student_fees for each row when (new.installment_no = 1) execute function public.notify_fee_new();

-- Payments: staff hear about a proof waiting for approval; the student hears the outcome.
create function public.notify_fee_payment() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_title text; v_slug text; v_student text;
begin
  select f.title into v_title from public.student_fees f where f.id = new.fee_id;
  select slug into v_slug from public.academies where id = new.academy_id;
  if tg_op = 'INSERT' then
    if new.status = 'pending' then
      select coalesce(nullif(full_name, ''), 'A student') into v_student from public.profiles where id = new.student_id;
      perform public.notify_users(new.academy_id, array_remove(public.scope_holders(new.academy_id, 'fees'), new.student_id), 'payment_submitted',
        v_student || ' sent a payment of ' || public.fmt_rs(new.amount_paisa), v_title,
        jsonb_build_object('student', v_student, 'title', v_title, 'amount_paisa', new.amount_paisa), '/academy/' || v_slug || '/fees', 'payment-submitted:' || new.id, false);
    elsif new.status = 'approved' then
      perform public.notify_users(new.academy_id, array[new.student_id], 'payment_received', 'Payment received: ' || public.fmt_rs(new.amount_paisa), v_title || ' (receipt ' || new.receipt_no || ')',
        jsonb_build_object('title', v_title, 'amount_paisa', new.amount_paisa, 'receipt_no', new.receipt_no), '/learn/fees', 'payment-received:' || new.id, true);
    end if;
  elsif new.status is distinct from old.status then
    if old.status = 'pending' and new.status = 'approved' then
      perform public.notify_users(new.academy_id, array[new.student_id], 'payment_received', 'Payment received: ' || public.fmt_rs(new.amount_paisa), v_title || ' (receipt ' || new.receipt_no || ')',
        jsonb_build_object('title', v_title, 'amount_paisa', new.amount_paisa, 'receipt_no', new.receipt_no), '/learn/fees', 'payment-received:' || new.id, true);
    elsif old.status = 'pending' and new.status = 'rejected' and new.reject_reason is distinct from 'The fee was cancelled' then
      perform public.notify_users(new.academy_id, array[new.student_id], 'payment_rejected', 'Payment not accepted: ' || public.fmt_rs(new.amount_paisa), new.reject_reason,
        jsonb_build_object('title', v_title, 'amount_paisa', new.amount_paisa, 'reason', new.reject_reason), '/learn/fees', 'payment-rejected:' || new.id, true);
    elsif old.status = 'approved' and new.status = 'voided' then
      perform public.notify_users(new.academy_id, array[new.student_id], 'payment_voided', 'A payment was cancelled: ' || public.fmt_rs(new.amount_paisa), new.reject_reason,
        jsonb_build_object('title', v_title, 'amount_paisa', new.amount_paisa, 'receipt_no', new.receipt_no, 'reason', new.reject_reason), '/learn/fees', 'payment-voided:' || new.id, true);
    end if;
  end if;
  return new;
end $$;
create trigger fee_payments_notify after insert or update of status on public.fee_payments for each row execute function public.notify_fee_payment();

-- Admissions: staff hear about a new enquiry; the applicant hears the decision.
create function public.notify_admission() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_slug text; v_course text;
begin
  select slug into v_slug from public.academies where id = new.academy_id;
  select title into v_course from public.courses where id = new.course_id;
  if tg_op = 'INSERT' then
    perform public.notify_users(new.academy_id, array_remove(public.scope_holders(new.academy_id, 'admissions'), new.user_id), 'admission_new',
      'New admission request from ' || new.full_name, v_course, jsonb_build_object('name', new.full_name, 'course', v_course),
      '/academy/' || v_slug || '/admissions', 'admission-new:' || new.id, false);
  elsif new.status is distinct from old.status and new.status in ('contacted', 'approved', 'rejected') then
    perform public.notify_users(new.academy_id, array[new.user_id], 'admission_decision',
      case new.status when 'approved' then 'Your admission was approved' when 'rejected' then 'Your admission request was not accepted' else 'The academy will contact you' end,
      coalesce(v_course, 'General enquiry'), jsonb_build_object('status', new.status, 'course', v_course),
      case new.status when 'approved' then '/learn' else '/learn/notifications' end, 'admission-' || new.status || ':' || new.id, true);
  end if;
  return new;
end $$;
create trigger admissions_notify after insert or update of status on public.admissions for each row execute function public.notify_admission();

revoke all on function public.notify_announcement(), public.notify_batch_added(), public.notify_class_cancelled(), public.notify_fee_new(),
  public.notify_fee_payment(), public.notify_admission() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------- the inbox
create function public.my_notifications(p_limit integer default 30, p_before timestamptz default null)
returns table (id uuid, academy_id uuid, academy_name text, academy_slug text, kind text, title text, body text, params jsonb, link text, created_at timestamptz, read_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return query
  select n.id, n.academy_id, a.name, a.slug, n.kind, n.title, n.body, n.params, n.link, n.created_at, n.read_at
  from public.notifications n left join public.academies a on a.id = n.academy_id
  where n.user_id = auth.uid() and (p_before is null or n.created_at < p_before)
  order by n.created_at desc, n.id
  limit greatest(1, least(coalesce(p_limit, 30), 100));
end $$;

create function public.my_unread_count(p_academy uuid default null) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.notifications n where n.user_id = auth.uid() and n.read_at is null and (p_academy is null or n.academy_id = p_academy);
$$;

-- p_ids null = mark everything read. Only ever touches the caller's own rows.
create function public.mark_notifications_read(p_ids uuid[] default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  with u as (update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids)) returning 1)
  select count(*) into v_count from u;
  return v_count;
end $$;

create function public.set_email_notifications(p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if p_enabled is null then raise exception 'Choose on or off' using errcode = '22023'; end if;
  insert into public.notification_prefs (user_id, email_enabled) values (auth.uid(), p_enabled)
  on conflict (user_id) do update set email_enabled = excluded.email_enabled;
end $$;

-- ---------------------------------------------------------------------------------------------------- email queue (academy side)
-- What staff see on the notifications page: how many emails are waiting, sent and failed, without anyone's address.
create function public.email_queue_status(p_academy uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return coalesce((select jsonb_build_object(
      'queued', count(*) filter (where status in ('queued', 'sending')), 'sent', count(*) filter (where status = 'sent'), 'failed', count(*) filter (where status = 'failed'),
      'last_error', (select o2.last_error from public.email_outbox o2 where o2.academy_id = p_academy and o2.status = 'failed' order by o2.created_at desc limit 1))
    from public.email_outbox o where o.academy_id = p_academy and o.created_at > now() - interval '30 days'), '{}'::jsonb);
end $$;

-- Give failed emails another go (for example after fixing the email settings).
create function public.retry_failed_emails(p_academy uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  with u as (update public.email_outbox set status = 'queued', attempts = 0, send_after = now(), last_error = null
             where academy_id = p_academy and status = 'failed' and created_at > now() - interval '7 days' returning 1)
  select count(*) into v_count from u;
  return v_count;
end $$;

-- Staff announcement helper for the dashboard: how many people an announcement would reach.
create function public.announcement_reach(p_academy uuid, p_course uuid default null) returns integer
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.is_academy_teacher(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_course is null then
    return (select count(distinct m.user_id)::integer from public.memberships m where m.academy_id = p_academy and m.status = 'active' and m.role in ('student', 'instructor'));
  end if;
  return (select count(distinct e.user_id)::integer from public.enrollments e join public.courses c on c.id = e.course_id
          where e.course_id = p_course and c.academy_id = p_academy and e.status = 'active');
end $$;

-- ------------------------------------------------------------------------------------------------ scheduled jobs (service key only)
-- Remind students and the teacher about classes starting in the next p_hours hours. Safe to run as often as you like.
create function public.queue_class_reminders(p_hours integer default 24) returns integer
language plpgsql security definer set search_path = '' as $$
declare s record; v_users uuid[]; v_total integer := 0; v_when text;
begin
  for s in
    select cs.id, cs.academy_id, cs.title, cs.starts_at, cs.join_url, b.name as batch_name, b.teacher_id, b.id as batch_id
    from public.class_sessions cs join public.academy_batches b on b.id = cs.batch_id join public.academies a on a.id = cs.academy_id
    where cs.status = 'scheduled' and cs.reminder_sent_at is null and a.status = 'active'
      and cs.starts_at > now() and cs.starts_at <= now() + make_interval(hours => greatest(1, least(coalesce(p_hours, 24), 72)))
    order by cs.starts_at limit 500
  loop
    select coalesce(array_agg(bs.student_id), '{}') into v_users from public.batch_students bs where bs.batch_id = s.batch_id and bs.status = 'active';
    if s.teacher_id is not null then v_users := v_users || s.teacher_id; end if;
    v_when := to_char(s.starts_at at time zone 'Asia/Karachi', 'FMDy, FMDD Mon, FMHH12:MI AM');
    v_total := v_total + public.notify_users(s.academy_id, v_users, 'class_reminder', 'Class: ' || s.title || ' at ' || v_when, s.batch_name,
      jsonb_build_object('batch', s.batch_name, 'title', s.title, 'starts_at', s.starts_at, 'join_url', s.join_url), '/learn/classes',
      'class-reminder:' || s.id || ':' || extract(epoch from s.starts_at)::bigint, true);
    update public.class_sessions set reminder_sent_at = now() where id = s.id;
  end loop;
  return v_total;
end $$;

-- Remind students about fees due within p_days days (once per fee) and fees already overdue (once a week).
create function public.queue_fee_reminders(p_days integer default 3) returns integer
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
        case r.state when 'overdue' then 'Overdue: ' else 'Due soon: ' end || r.title || ' (' || public.fmt_rs(r.balance_paisa) || ')',
        'Due ' || to_char(r.due_on, 'FMDD Mon YYYY') || case when r.installment_of > 1 then ', instalment ' || r.installment_no || ' of ' || r.installment_of else '' end,
        jsonb_build_object('title', r.title, 'balance_paisa', r.balance_paisa, 'due_on', r.due_on, 'installment_no', r.installment_no, 'installment_of', r.installment_of),
        '/learn/fees', case r.state when 'overdue' then 'fee-overdue:' || r.fee_id || ':' || v_week else 'fee-due:' || r.fee_id end, true);
    end loop;
  end loop;
  return v_total;
end $$;

-- The mailer takes a batch of waiting emails. A row stuck "sending" for ten minutes (the job died) is taken again.
create function public.claim_emails(p_limit integer default 25)
returns table (id uuid, academy_id uuid, academy_name text, academy_slug text, academy_logo text, academy_color text, academy_contact text, user_id uuid, locale text, to_email text,
               kind text, subject text, body text, params jsonb, link text, attempts integer)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with picked as (
    select o.id from public.email_outbox o
    where (o.status = 'queued' and o.send_after <= now()) or (o.status = 'sending' and o.claimed_at < now() - interval '10 minutes')
    order by o.send_after, o.created_at limit greatest(1, least(coalesce(p_limit, 25), 100)) for update skip locked
  ), marked as (
    update public.email_outbox e set status = 'sending', claimed_at = now(), attempts = e.attempts + 1 from picked p where e.id = p.id returning e.*
  )
  select m.id, m.academy_id, a.name, a.slug, a.logo_url, a.brand_color, a.contact_email, m.user_id, coalesce(pr.preferred_locale, 'en-pk'), m.to_email,
         m.kind, m.subject, m.body, m.params, m.link, m.attempts
  from marked m left join public.academies a on a.id = m.academy_id left join public.profiles pr on pr.id = m.user_id;
end $$;

-- The mailer reports back. A failure is tried again later (10 minutes, then 1 hour, then 6 hours) and given up after four attempts.
create function public.finish_email(p_id uuid, p_ok boolean, p_error text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.email_outbox%rowtype;
begin
  select * into e from public.email_outbox where id = p_id for update;
  if not found then return; end if;
  if p_ok then
    update public.email_outbox set status = 'sent', sent_at = now(), last_error = null where id = p_id;
  elsif e.attempts >= 4 then
    update public.email_outbox set status = 'failed', last_error = left(p_error, 500) where id = p_id;
  else
    update public.email_outbox set status = 'queued', last_error = left(p_error, 500),
      send_after = now() + case e.attempts when 1 then interval '10 minutes' when 2 then interval '1 hour' else interval '6 hours' end where id = p_id;
  end if;
end $$;

-- Housekeeping: drop sent mail and read notifications after a while.
create function public.prune_notifications() returns integer
language plpgsql security definer set search_path = '' as $$
declare a integer; b integer;
begin
  with d as (delete from public.email_outbox where status in ('sent', 'failed') and created_at < now() - interval '60 days' returning 1) select count(*) into a from d;
  with d as (delete from public.notifications where created_at < now() - interval '180 days' returning 1) select count(*) into b from d;
  return a + b;
end $$;

-- ---------------------------------------------------------------------------------------------------------------- grants
revoke execute on function
  public.my_notifications(integer, timestamptz), public.my_unread_count(uuid), public.mark_notifications_read(uuid[]), public.set_email_notifications(boolean),
  public.email_queue_status(uuid), public.retry_failed_emails(uuid), public.announcement_reach(uuid, uuid),
  public.queue_class_reminders(integer), public.queue_fee_reminders(integer), public.claim_emails(integer), public.finish_email(uuid, boolean, text), public.prune_notifications()
from public, anon, authenticated;
grant execute on function
  public.my_notifications(integer, timestamptz), public.my_unread_count(uuid), public.mark_notifications_read(uuid[]), public.set_email_notifications(boolean),
  public.email_queue_status(uuid), public.retry_failed_emails(uuid), public.announcement_reach(uuid, uuid)
to authenticated;
grant execute on function
  public.queue_class_reminders(integer), public.queue_fee_reminders(integer), public.claim_emails(integer), public.finish_email(uuid, boolean, text), public.prune_notifications()
to service_role;
grant select, update, delete, insert on public.email_outbox, public.notifications to service_role;
