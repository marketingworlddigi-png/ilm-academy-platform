-- Migration 42: enquiries and reviews.
--
-- Enquiries: a visitor who is not ready to apply (and may not want an account yet) asks the academy a question from its public page. The
-- staff who run admissions see it in an inbox, mark it handled and keep a short note. Because anyone can send one, the database limits it:
-- 30 an hour per academy, 3 a day from the same phone number or email, and at most 1000 kept. The app adds a hidden-field check on top.
--
-- Reviews: a student who has been at the academy for at least a week rates it from 1 to 5 stars and writes a few lines. One review per
-- student per academy (writing again replaces it). It shows on the academy's public page with the student's first name and the academy's
-- reply. The owner and full administrators may reply and may hide a review, but hiding needs a written reason that the student can read, so a
-- bad review cannot be made to vanish quietly. The average and the star counts are worked out only from reviews that are shown.

-- Two more kinds of notice.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('announcement', 'class_reminder', 'class_cancelled', 'batch_added', 'fee_new', 'fee_due', 'fee_overdue',
  'payment_received', 'payment_rejected', 'payment_voided', 'payment_submitted', 'admission_new', 'admission_decision', 'general', 'report_card', 'recitation_new', 'recitation_reviewed',
  'enquiry_new', 'review_new'));

-- ------------------------------------------------------------------------------------------------------------------------ enquiries
create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  course_id uuid references public.courses (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  full_name text not null check (char_length(full_name) between 2 and 120),
  phone text check (phone is null or phone ~ '^\+?[0-9 ()-]{7,20}$'),
  email text check (email is null or (char_length(email) between 5 and 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  message text not null check (char_length(message) between 5 and 1000),
  status text not null default 'new' check (status in ('new', 'handled')),
  note text check (note is null or char_length(note) <= 500),
  handled_by uuid references auth.users (id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (phone is not null or email is not null),
  check ((status = 'handled') = (handled_at is not null))
);
create index enquiries_inbox_idx on public.enquiries (academy_id, status, created_at);
create trigger enquiries_touch before update on public.enquiries for each row execute function public.touch_updated_at();

alter table public.enquiries enable row level security;
create policy enquiries_staff_read on public.enquiries for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'admissions'));
revoke all on public.enquiries from anon, authenticated;
grant select on public.enquiries to authenticated;

-- Anyone may ask. Signed in or not, the question is stored with the contact details they gave.
create function public.submit_enquiry(p_slug text, p_name text, p_phone text, p_email text, p_message text, p_course uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_message text := trim(coalesce(p_message, ''));
  v_digits text; a public.academies%rowtype; v_id uuid; v_course text;
begin
  if char_length(v_name) not between 2 and 120 then raise exception 'Enter your name' using errcode = '22023'; end if;
  if v_phone is null and v_email is null then raise exception 'Enter a phone or WhatsApp number or an email so the academy can reply' using errcode = '22023'; end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'Enter a valid phone or WhatsApp number' using errcode = '22023'; end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then raise exception 'Enter a valid email address' using errcode = '22023'; end if;
  if char_length(v_message) not between 5 and 1000 then raise exception 'Write your question (5 to 1000 characters)' using errcode = '22023'; end if;

  select * into a from public.academies where slug = lower(coalesce(p_slug, '')) and status = 'active' and deleted_at is null;
  if not found or not public.academy_is_live(a.id) then raise exception 'This academy is not taking questions right now' using errcode = '55000'; end if;
  if p_course is not null then
    select title into v_course from public.courses where id = p_course and academy_id = a.id and status = 'published' and deleted_at is null;
    if not found then raise exception 'Course not found' using errcode = 'P0002'; end if;
  end if;

  v_digits := case when v_phone is null then null else regexp_replace(v_phone, '[^0-9]', '', 'g') end;
  if (select count(*) from public.enquiries where academy_id = a.id and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'The academy has had many questions in the last hour. Please try again later, or message them on WhatsApp.' using errcode = '53400';
  end if;
  if (select count(*) from public.enquiries where academy_id = a.id and created_at > now() - interval '1 day'
        and ((v_digits is not null and regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g') = v_digits) or (v_email is not null and email = v_email))) >= 3 then
    raise exception 'You have already sent a few questions today. The academy will reply soon.' using errcode = '53400';
  end if;
  if (select count(*) from public.enquiries where academy_id = a.id) >= 1000 then
    raise exception 'The academy''s question box is full right now. Please message them on WhatsApp.' using errcode = '53400';
  end if;

  insert into public.enquiries (academy_id, course_id, user_id, full_name, phone, email, message)
  values (a.id, p_course, auth.uid(), v_name, v_phone, v_email, v_message) returning id into v_id;

  perform public.notify_users(a.id, array_remove(public.scope_holders(a.id, 'admissions'), auth.uid()), 'enquiry_new',
    'New question from ' || v_name, left(v_message, 200), jsonb_build_object('name', v_name, 'course', v_course),
    '/academy/' || a.slug || '/enquiries', 'enquiry-new:' || v_id, false);
  return v_id;
end $$;

-- Staff: questions still waiting come first, oldest first, so none is left behind; handled ones follow, newest first.
create function public.enquiry_inbox(p_academy uuid, p_limit integer default 100)
returns table (id uuid, full_name text, phone text, email text, message text, course_title text, status text, note text, handled_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'admissions')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select e.id, e.full_name, e.phone, e.email, e.message, c.title, e.status, e.note, e.handled_at, e.created_at
  from public.enquiries e left join public.courses c on c.id = e.course_id
  where e.academy_id = p_academy
  order by (e.status <> 'new'), case when e.status = 'new' then e.created_at end, e.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 200);
end $$;

-- Mark a question handled (or put it back), and keep a short note about what was done.
create function public.handle_enquiry(p_id uuid, p_handled boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.enquiries%rowtype; v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into e from public.enquiries where id = p_id for update;
  if not found or not (public.is_super_admin() or public.has_scope(e.academy_id, 'admissions')) then raise exception 'That question was not found' using errcode = 'P0002'; end if;
  if v_note is not null and char_length(v_note) > 500 then raise exception 'Keep the note under 500 characters' using errcode = '22023'; end if;
  update public.enquiries set
    status = case when coalesce(p_handled, true) then 'handled' else 'new' end,
    note = v_note,
    handled_by = case when coalesce(p_handled, true) then auth.uid() else null end,
    handled_at = case when coalesce(p_handled, true) then coalesce(e.handled_at, now()) else null end
  where id = p_id;
end $$;

create function public.delete_enquiry(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.enquiries%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into e from public.enquiries where id = p_id for update;
  if not found or not (public.is_super_admin() or public.has_scope(e.academy_id, 'admissions')) then raise exception 'That question was not found' using errcode = 'P0002'; end if;
  delete from public.enquiries where id = p_id;
end $$;

-- --------------------------------------------------------------------------------------------------------------------------- reviews
create table public.academy_reviews (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text not null check (char_length(body) between 10 and 600),
  hidden boolean not null default false,
  hidden_reason text check (hidden_reason is null or char_length(hidden_reason) between 5 and 200),
  reply text check (reply is null or char_length(reply) between 1 and 600),
  replied_by uuid references auth.users (id) on delete set null,
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (academy_id, student_id),
  check (hidden = (hidden_reason is not null)),
  check ((reply is null) = (replied_at is null))
);
create index academy_reviews_shown_idx on public.academy_reviews (academy_id, created_at desc) where not hidden;
create trigger academy_reviews_touch before update on public.academy_reviews for each row execute function public.touch_updated_at();

alter table public.academy_reviews enable row level security;
create policy academy_reviews_read on public.academy_reviews for select to authenticated
  using (student_id = auth.uid() or public.is_super_admin() or public.is_academy_staff(academy_id));
revoke all on public.academy_reviews from anon, authenticated;
grant select on public.academy_reviews to authenticated;

-- The student's own state at one academy: whether they may write a review yet, and the review they wrote.
create function public.my_review_state(p_academy uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_since timestamptz; r public.academy_reviews%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select min(m.created_at) into v_since from public.memberships m
    where m.academy_id = p_academy and m.user_id = auth.uid() and m.role = 'student' and m.status = 'active';
  if v_since is null then return null; end if;
  select * into r from public.academy_reviews where academy_id = p_academy and student_id = auth.uid();
  return jsonb_build_object(
    'eligible', v_since <= now() - interval '7 days', 'eligible_from', v_since + interval '7 days',
    'review', case when r.id is null then null else jsonb_build_object(
      'id', r.id, 'rating', r.rating, 'body', r.body, 'hidden', r.hidden, 'hidden_reason', r.hidden_reason,
      'reply', r.reply, 'replied_at', r.replied_at, 'created_at', r.created_at, 'updated_at', r.updated_at) end);
end $$;

-- Write or change the signed-in student's review. A review the academy has hidden stays hidden when it is edited.
create function public.submit_review(p_academy uuid, p_rating integer, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_body text := trim(coalesce(p_body, ''));
  v_id uuid; v_new boolean; v_slug text; v_name text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not public.is_academy_student(p_academy) then raise exception 'Only students of this academy can review it' using errcode = '42501'; end if;
  if not exists (select 1 from public.memberships m where m.academy_id = p_academy and m.user_id = auth.uid() and m.role = 'student' and m.status = 'active'
                   and m.created_at <= now() - interval '7 days') then
    raise exception 'You can write a review after your first week at this academy' using errcode = '55000';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'Choose a rating from 1 to 5 stars' using errcode = '22023'; end if;
  if char_length(v_body) not between 10 and 600 then raise exception 'Write a few lines about your experience (10 to 600 characters)' using errcode = '22023'; end if;

  insert into public.academy_reviews (academy_id, student_id, rating, body) values (p_academy, auth.uid(), p_rating, v_body)
  on conflict (academy_id, student_id) do update set rating = excluded.rating, body = excluded.body
  returning id, (xmax = 0) into v_id, v_new;

  if v_new then
    select slug into v_slug from public.academies where id = p_academy;
    select coalesce(nullif(split_part(trim(full_name), ' ', 1), ''), 'A student') into v_name from public.profiles where id = auth.uid();
    perform public.notify_users(p_academy,
      (select coalesce(array_agg(m.user_id), '{}'::uuid[]) from public.memberships m
        where m.academy_id = p_academy and m.status = 'active' and (m.role = 'academy_owner' or (m.role = 'academy_admin' and m.scopes is null))),
      'review_new', coalesce(v_name, 'A student') || ' left a review', left(v_body, 200),
      jsonb_build_object('name', coalesce(v_name, 'A student'), 'rating', p_rating), '/academy/' || v_slug || '/reviews', 'review-new:' || v_id, false);
  end if;
  return v_id;
end $$;

create function public.delete_my_review(p_academy uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  delete from public.academy_reviews where academy_id = p_academy and student_id = auth.uid();
  if not found then raise exception 'You have not written a review here' using errcode = 'P0002'; end if;
end $$;

-- Owner and full administrators: every review including hidden ones, newest first.
create function public.review_inbox(p_academy uuid, p_limit integer default 100)
returns table (id uuid, student_name text, rating smallint, body text, hidden boolean, hidden_reason text, reply text, replied_at timestamptz, created_at timestamptz, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select r.id, coalesce(nullif(p.full_name, ''), 'Student'), r.rating, r.body, r.hidden, r.hidden_reason, r.reply, r.replied_at, r.created_at, r.updated_at
  from public.academy_reviews r left join public.profiles p on p.id = r.student_id
  where r.academy_id = p_academy
  order by r.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 200);
end $$;

-- The academy's public reply. An empty reply removes it.
create function public.reply_to_review(p_id uuid, p_reply text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.academy_reviews%rowtype; v_reply text := nullif(trim(coalesce(p_reply, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into r from public.academy_reviews where id = p_id for update;
  if not found or not (public.is_super_admin() or public.is_academy_staff(r.academy_id)) then raise exception 'That review was not found' using errcode = 'P0002'; end if;
  if v_reply is not null and char_length(v_reply) > 600 then raise exception 'Keep the reply under 600 characters' using errcode = '22023'; end if;
  update public.academy_reviews set reply = v_reply, replied_by = case when v_reply is null then null else auth.uid() end,
    replied_at = case when v_reply is null then null else now() end where id = p_id;
end $$;

-- Hide a review from the public page (with a reason the student can read) or show it again.
create function public.set_review_hidden(p_id uuid, p_hidden boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.academy_reviews%rowtype; v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into r from public.academy_reviews where id = p_id for update;
  if not found or not (public.is_super_admin() or public.is_academy_staff(r.academy_id)) then raise exception 'That review was not found' using errcode = 'P0002'; end if;
  if coalesce(p_hidden, false) then
    if v_reason is null or char_length(v_reason) not between 5 and 200 then
      raise exception 'Write the reason for hiding this review (5 to 200 characters). The student can read it.' using errcode = '22023';
    end if;
    update public.academy_reviews set hidden = true, hidden_reason = v_reason where id = p_id;
  else
    update public.academy_reviews set hidden = false, hidden_reason = null where id = p_id;
  end if;
end $$;

-- What the academy's public page shows: the average, how many reviews gave each number of stars, and the latest shown reviews.
-- Only reviews that are not hidden are counted. Each carries the student's first name only.
create function public.public_reviews(p_slug text, p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a_id uuid; v_count integer; v_avg numeric;
begin
  select id into a_id from public.academies where slug = lower(coalesce(p_slug, '')) and status = 'active' and deleted_at is null;
  if a_id is null then return null; end if;
  select count(*), round(avg(rating)::numeric, 1) into v_count, v_avg from public.academy_reviews where academy_id = a_id and not hidden;
  return jsonb_build_object(
    'count', v_count, 'average', v_avg,
    'stars', (select jsonb_build_object('1', count(*) filter (where rating = 1), '2', count(*) filter (where rating = 2), '3', count(*) filter (where rating = 3),
                                        '4', count(*) filter (where rating = 4), '5', count(*) filter (where rating = 5))
              from public.academy_reviews where academy_id = a_id and not hidden),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'rating', x.rating, 'body', x.body, 'name', x.name, 'created_at', x.created_at, 'reply', x.reply, 'replied_at', x.replied_at)
                       order by x.created_at desc)
      from (select r.id, r.rating, r.body, r.created_at, r.reply, r.replied_at, coalesce(nullif(split_part(trim(p.full_name), ' ', 1), ''), 'Student') as name
            from public.academy_reviews r left join public.profiles p on p.id = r.student_id
            where r.academy_id = a_id and not r.hidden
            order by r.created_at desc limit least(greatest(coalesce(p_limit, 20), 1), 50)) x), '[]'::jsonb));
end $$;

revoke execute on function
  public.submit_enquiry(text, text, text, text, text, uuid), public.enquiry_inbox(uuid, integer), public.handle_enquiry(uuid, boolean, text), public.delete_enquiry(uuid),
  public.my_review_state(uuid), public.submit_review(uuid, integer, text), public.delete_my_review(uuid), public.review_inbox(uuid, integer),
  public.reply_to_review(uuid, text), public.set_review_hidden(uuid, boolean, text), public.public_reviews(text, integer)
from public, anon;
grant execute on function public.submit_enquiry(text, text, text, text, text, uuid), public.public_reviews(text, integer) to anon, authenticated;
grant execute on function
  public.enquiry_inbox(uuid, integer), public.handle_enquiry(uuid, boolean, text), public.delete_enquiry(uuid),
  public.my_review_state(uuid), public.submit_review(uuid, integer, text), public.delete_my_review(uuid), public.review_inbox(uuid, integer),
  public.reply_to_review(uuid, text), public.set_review_hidden(uuid, boolean, text)
to authenticated;
