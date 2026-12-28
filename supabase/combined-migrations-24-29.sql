-- Combined migrations 24 to 29 for the Ilm Academy Platform, in order. Run once in the Supabase SQL editor (project: education-platform).
-- Run it only after migrations 1 to 23 are applied. The Tanzeem-ul-Madaris seed (seed/tanzeem-ul-madaris.sql) is separate and goes after this.

-- ===== 20261115000024_profile_registration_details.sql =====
-- Migration 24: registration details on the profile, so the platform admin can see who has registered.
-- Before: gender, country and study stage entered at sign-up lived only in the auth metadata, which no admin page can read.
-- Now: three nullable columns on public.profiles, filled at sign-up by the existing trigger, and backfilled for accounts
-- that already exist. A super admin already reads every profile through the profiles_select policy, so no policy changes.
--   * gender       'male' | 'female'. Asked at registration from now on; accounts made before this have none until
--                  the student adds it on My account.
--   * country      two-letter code chosen on the sign-up form (e.g. PK; ZZ = another country).
--   * study_level  'new', 'I' to 'IV' or 'unsure', as chosen on the sign-up form.
-- Not copied: email address and WhatsApp number. They stay in the auth account only.
-- The trigger turns any unexpected value into NULL instead of raising, so a malformed sign-up request can never be
-- rejected by this table. Adds columns and replaces one function in place; no DROP, no data deleted.
-- Safe to run once, after migration 23.

alter table public.profiles
  add column if not exists gender text check (gender in ('male', 'female')),
  add column if not exists country text check (country ~ '^[A-Z]{2}$'),
  add column if not exists study_level text check (study_level in ('new', 'I', 'II', 'III', 'IV', 'unsure'));

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, full_name, gender, country, study_level)
  values (
    new.id,
    m ->> 'full_name',
    case when m ->> 'gender' in ('male', 'female') then m ->> 'gender' end,
    case when m ->> 'country' ~ '^[A-Z]{2}$' then m ->> 'country' end,
    case when m ->> 'study_level' in ('new', 'I', 'II', 'III', 'IV', 'unsure') then m ->> 'study_level' end
  ) on conflict do nothing;
  return new;
end $$;

-- Backfill the accounts that already exist from what they typed at sign-up (never overwrites a value already set).
update public.profiles p set
  country     = coalesce(p.country,     case when u.raw_user_meta_data ->> 'country' ~ '^[A-Z]{2}$' then u.raw_user_meta_data ->> 'country' end),
  study_level = coalesce(p.study_level, case when u.raw_user_meta_data ->> 'study_level' in ('new', 'I', 'II', 'III', 'IV', 'unsure') then u.raw_user_meta_data ->> 'study_level' end)
from auth.users u
where u.id = p.id;


-- ===== 20261116000025_academy_platform.sql =====
-- Migration 25: the academy platform (white-label dashboard, admissions, SaaS billing, platform-wide visibility).
-- Additive: new columns, tables, functions and triggers. Five existing functions are replaced in place with the same signature
-- (academies_guard, is_enrolled, enroll_in_course; nothing is dropped and no data is deleted).
--
-- The business model this encodes:
--   * An academy pays the platform a monthly subscription for the software. Students are the academy's own; the platform
--     never charges them and takes no cut.
--   * Courses are priced by the academy (fee_paisa, informational: the academy collects its own fees). A course with a fee
--     is by admission: the student applies, the academy approves, and approval enrolls them. Free courses stay open.
--     Free preview lessons are the demo classes.
--   * What the academy pays for is limited by its plan: courses and teachers are hard limits, students are a soft limit,
--     and white-labelling (hiding "Powered by Ilm Academy") is a plan feature.
--   * Billing is manual like the rest of the platform (bank transfer, JazzCash, Easypaisa): no gateway, no cron. The state of an
--     academy's subscription is computed from dates, so nothing has to run on a timer.
--   * A lapsed academy stops taking NEW students (applications, joining, new enrollments). People already learning keep access.
-- Clients only ever read the new tables. Writes go through the functions below, except announcements (row-level security).
-- Safe to run once, after migration 24.

-- ------------------------------------------------------------------ 1. academy profile and branding
alter table public.academies
  add column tagline text check (tagline is null or char_length(tagline) <= 140),
  add column welcome_message text check (welcome_message is null or char_length(welcome_message) <= 600),
  add column logo_url text check (logo_url is null or (logo_url ~ '^https://[^[:space:]]+$' and char_length(logo_url) <= 400)),
  add column cover_url text check (cover_url is null or (cover_url ~ '^https://[^[:space:]]+$' and char_length(cover_url) <= 400)),
  add column brand_color text check (brand_color is null or brand_color ~ '^#[0-9a-fA-F]{6}$'),
  add column accent_color text check (accent_color is null or accent_color ~ '^#[0-9a-fA-F]{6}$'),
  add column contact_email text check (contact_email is null or (contact_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' and char_length(contact_email) <= 254)),
  add column contact_whatsapp text check (contact_whatsapp is null or contact_whatsapp ~ '^\+?[0-9 ()-]{7,20}$'),
  add column website_url text check (website_url is null or (website_url ~ '^https?://[^[:space:]]+$' and char_length(website_url) <= 300)),
  add column facebook_url text check (facebook_url is null or (facebook_url ~ '^https?://[^[:space:]]+$' and char_length(facebook_url) <= 300)),
  add column youtube_url text check (youtube_url is null or (youtube_url ~ '^https?://[^[:space:]]+$' and char_length(youtube_url) <= 300)),
  add column instagram_url text check (instagram_url is null or (instagram_url ~ '^https?://[^[:space:]]+$' and char_length(instagram_url) <= 300)),
  add column city text check (city is null or char_length(city) <= 80),
  add column country text check (country is null or country ~ '^[A-Z]{2}$'),
  add column admissions_open boolean not null default true,
  add column hide_platform_brand boolean not null default false;

-- Public images for the storefront (logo, cover). Anyone reads; only that academy's owner/admins write inside their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('academy-assets', 'academy-assets', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;
create policy academy_assets_read on storage.objects for select to anon, authenticated using (bucket_id = 'academy-assets');
create policy academy_assets_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'academy-assets' and public.is_academy_staff(((storage.foldername(name))[1])::uuid));
create policy academy_assets_update on storage.objects for update to authenticated
  using (bucket_id = 'academy-assets' and public.is_academy_staff(((storage.foldername(name))[1])::uuid));
create policy academy_assets_delete on storage.objects for delete to authenticated
  using (bucket_id = 'academy-assets' and public.is_academy_staff(((storage.foldername(name))[1])::uuid));

-- ------------------------------------------------------------------ 2. what the academy pays: plans and subscription
-- Seeded with PLACEHOLDER prices. They are editable by a platform administrator (Admin > Academy plans) and must be set
-- by the owner of the platform before any academy is charged.
create table public.academy_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (char_length(name) between 2 and 80),
  description text check (description is null or char_length(description) <= 500),
  price_paisa integer not null check (price_paisa >= 0),            -- per month
  max_courses integer check (max_courses is null or max_courses > 0),   -- null = unlimited
  max_teachers integer check (max_teachers is null or max_teachers > 0),
  max_students integer check (max_students is null or max_students > 0), -- soft: shown as usage, never blocks a student
  white_label boolean not null default false,
  trial_days integer not null default 0 check (trial_days between 0 and 90),
  is_default boolean not null default false,                       -- the plan a new academy starts on
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index academy_plans_one_default on public.academy_plans (is_default) where is_default;
create trigger academy_plans_touch before update on public.academy_plans for each row execute function public.touch_updated_at();

insert into public.academy_plans (code, name, description, price_paisa, max_courses, max_teachers, max_students, white_label, trial_days, is_default, sort_order) values
  ('starter', 'Starter', 'For a small academy getting its first courses online.', 499900, 5, 3, 100, false, 14, true, 1),
  ('growth', 'Growth', 'For a growing academy: more courses, more teachers, your own branding.', 999900, 25, 15, 500, true, 0, false, 2),
  ('scale', 'Scale', 'For large institutions: no limits on courses or teachers, fully white-labelled.', 1999900, null, null, 5000, true, 0, false, 3);

create table public.academy_subscriptions (
  academy_id uuid primary key references public.academies (id) on delete cascade,
  plan_id uuid not null references public.academy_plans (id),
  status text not null default 'trialing' check (status in ('trialing', 'active')),
  trial_ends_at timestamptz,        -- starts counting when the academy is approved, not when it registers
  paid_through timestamptz,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger academy_subscriptions_touch before update on public.academy_subscriptions for each row execute function public.touch_updated_at();

-- Every academy has a subscription row. Existing academies are backfilled onto the default plan; active ones get a fresh trial.
insert into public.academy_subscriptions (academy_id, plan_id, status, trial_ends_at)
select a.id, p.id, 'trialing', case when a.status = 'active' then now() + make_interval(days => p.trial_days) end
from public.academies a cross join (select id, trial_days from public.academy_plans where is_default) p;

create function public.academies_subscription() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_plan public.academy_plans%rowtype;
begin
  if tg_op = 'INSERT' then
    select * into v_plan from public.academy_plans where is_default;
    if found then
      insert into public.academy_subscriptions (academy_id, plan_id) values (new.id, v_plan.id) on conflict do nothing;
    end if;
  elsif new.status = 'active' and old.status is distinct from 'active' then
    -- the trial starts when the academy is approved
    update public.academy_subscriptions s set trial_ends_at = now() + make_interval(days => pl.trial_days)
    from public.academy_plans pl
    where s.academy_id = new.id and pl.id = s.plan_id and s.status = 'trialing' and s.trial_ends_at is null;
  end if;
  return new;
end $$;
create trigger academies_subscription_trg after insert or update of status on public.academies
  for each row execute function public.academies_subscription();

-- Where the subscription stands, from dates alone: trial | active | grace | lapsed. No subscription row counts as active.
create function public.academy_billing_state(p_academy uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when s.status = 'trialing' then
        case when s.trial_ends_at is null or s.trial_ends_at > now() then 'trial'
             when s.trial_ends_at + interval '3 days' > now() then 'grace' else 'lapsed' end
      else
        case when s.paid_through is null or s.paid_through > now() then 'active'
             when s.paid_through + interval '7 days' > now() then 'grace' else 'lapsed' end
    end
    from public.academy_subscriptions s where s.academy_id = p_academy), 'active');
$$;

-- Live = may take new students. A lapsed academy keeps its existing learners.
create function public.academy_is_live(p_academy uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.academy_billing_state(p_academy) in ('trial', 'active', 'grace');
$$;
revoke all on function public.academy_billing_state(uuid), public.academy_is_live(uuid) from public;
grant execute on function public.academy_billing_state(uuid), public.academy_is_live(uuid) to anon, authenticated;

-- ------------------------------------------------------------------ 3. invoices (manual payments, like the student plans)
create type public.invoice_status as enum ('open', 'submitted', 'paid', 'void');

create table public.academy_invoices (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('INV-' || upper(substr(md5(gen_random_uuid()::text), 1, 8))),
  academy_id uuid not null references public.academies (id) on delete restrict,
  plan_id uuid not null references public.academy_plans (id),
  plan_name text not null,             -- snapshot: later plan edits never change what this invoice bought
  period_start date not null,
  period_end date not null check (period_end > period_start),
  amount_paisa integer not null check (amount_paisa > 0),
  status public.invoice_status not null default 'open',
  method_code text references public.payment_methods (code),
  reference text check (reference is null or char_length(reference) between 4 and 80),
  reference_norm text,
  payer_note text check (payer_note is null or char_length(payer_note) <= 500),
  review_note text check (review_note is null or char_length(review_note) <= 500),
  created_by uuid references auth.users (id) on delete set null,
  submitted_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger academy_invoices_touch before update on public.academy_invoices for each row execute function public.touch_updated_at();
create index academy_invoices_academy_idx on public.academy_invoices (academy_id, created_at desc);
create index academy_invoices_queue_idx on public.academy_invoices (status, submitted_at);
-- One live invoice per academy, and a transaction ID can back only one live payment.
create unique index academy_invoices_one_live on public.academy_invoices (academy_id) where status in ('open', 'submitted');
create unique index academy_invoices_ref_uniq on public.academy_invoices (reference_norm) where reference_norm is not null and status in ('submitted', 'paid');

-- ------------------------------------------------------------------ 4. courses: price and how students get in
alter table public.courses
  add column enrollment_mode text not null default 'open' check (enrollment_mode in ('open', 'admission')),
  add column fee_paisa integer not null default 0 check (fee_paisa between 0 and 100000000),
  add column fee_period text not null default 'one_time' check (fee_period in ('one_time', 'monthly')),
  add column starts_on date,
  add column seats integer check (seats is null or seats between 1 and 100000),
  add constraint courses_fee_needs_admission check (fee_paisa = 0 or enrollment_mode = 'admission');

-- ------------------------------------------------------------------ 5. students belong to the academy
alter table public.memberships
  add column phone text check (phone is null or phone ~ '^\+?[0-9 ()-]{7,20}$');

create function public.is_academy_student(p_academy uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_academy_role(p_academy, array['student']::public.membership_role[]);
$$;
revoke all on function public.is_academy_student(uuid) from public;
grant execute on function public.is_academy_student(uuid) to anon, authenticated;

-- A suspended or removed student cannot open the academy's courses, whatever their enrollment says. Reinstating restores everything.
create or replace function public.is_enrolled(p_course uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and public.course_is_public(p_course)
    and exists (select 1 from public.enrollments e where e.course_id = p_course and e.user_id = auth.uid() and e.status = 'active')
    and not exists (select 1 from public.memberships m join public.courses c on c.academy_id = m.academy_id
                    where c.id = p_course and m.user_id = auth.uid() and m.role = 'student' and m.status in ('suspended', 'removed'));
$$;

-- Anyone who enrolls in an academy's course becomes one of its students.
create function public.enrollments_join_academy() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.memberships (academy_id, user_id, role, status)
  select c.academy_id, new.user_id, 'student'::public.membership_role, 'active'::public.membership_status from public.courses c where c.id = new.course_id
  on conflict (academy_id, user_id, role) do nothing;
  return new;
end $$;
create trigger enrollments_join_academy_trg after insert on public.enrollments for each row execute function public.enrollments_join_academy();

-- Existing enrollments become student memberships too.
insert into public.memberships (academy_id, user_id, role, status)
select distinct c.academy_id, e.user_id, 'student'::public.membership_role, 'active'::public.membership_status
from public.enrollments e join public.courses c on c.id = e.course_id
on conflict (academy_id, user_id, role) do nothing;

-- The shared enrollment step (self-service and approval both use it). Not callable by clients.
create function public.enroll_user(p_course uuid, p_user uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.enrollments%rowtype; c public.courses%rowtype; v_seats integer; v_had boolean;
begin
  select * into c from public.courses where id = p_course and deleted_at is null;
  if not found then raise exception 'Course not found' using errcode = 'P0002'; end if;
  select * into e from public.enrollments where course_id = p_course and user_id = p_user for update;
  v_had := found;   -- the seat count below would reset FOUND
  if v_had and e.status = 'active' then return e.id; end if;
  if v_had and e.status = 'removed' then raise exception 'You cannot enroll in this course. Contact the academy.' using errcode = '42501'; end if;
  if c.seats is not null then
    select count(*) into v_seats from public.enrollments where course_id = p_course and status = 'active';
    if v_seats >= c.seats then raise exception 'This course is full' using errcode = '55000'; end if;
  end if;
  if exists (select 1 from public.memberships m where m.academy_id = c.academy_id and m.user_id = p_user and m.role = 'student' and m.status in ('suspended', 'removed')) then
    raise exception 'You cannot enroll in this course. Contact the academy.' using errcode = '42501';
  end if;
  if v_had then update public.enrollments set status = 'active' where id = e.id; return e.id; end if;
  insert into public.enrollments (course_id, user_id) values (p_course, p_user) returning id into e.id;
  return e.id;
end $$;
revoke all on function public.enroll_user(uuid, uuid) from public, anon, authenticated;

-- Self-service enrollment: free, open courses only. Courses with a fee or by admission go through an application.
create or replace function public.enroll_in_course(p_course uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.enrollments%rowtype; c public.courses%rowtype; v_had boolean;
begin
  if auth.uid() is null then raise exception 'Sign in to enroll' using errcode = '28000'; end if;
  if not public.course_is_public(p_course) then raise exception 'Course not found' using errcode = 'P0002'; end if;
  select * into e from public.enrollments where course_id = p_course and user_id = auth.uid();
  v_had := found;
  if v_had and e.status = 'active' then return e.id; end if;
  select * into c from public.courses where id = p_course;
  -- Someone who was admitted and later withdrew may come back; a first enrollment in an admission course may not.
  if c.enrollment_mode = 'admission' and not v_had then
    raise exception 'This course is by admission. Apply to the academy to join it.' using errcode = '42501';
  end if;
  if not v_had and not public.academy_is_live(c.academy_id) then
    raise exception 'This academy is not taking new students right now' using errcode = '55000';
  end if;
  return public.enroll_user(p_course, auth.uid());
end $$;

-- Following an academy: the sign-up link a student gets from the academy ends here.
create function public.join_academy(p_academy uuid, p_phone text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.memberships%rowtype; v_phone text := nullif(trim(coalesce(p_phone, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign in to join' using errcode = '28000'; end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'Enter a valid phone number' using errcode = '22023'; end if;
  if not exists (select 1 from public.academies where id = p_academy and status = 'active' and deleted_at is null) then
    raise exception 'Academy not found' using errcode = 'P0002';
  end if;
  select * into m from public.memberships where academy_id = p_academy and user_id = auth.uid() and role = 'student';
  if found then
    if m.status in ('suspended', 'removed') then raise exception 'You cannot join this academy. Contact the academy.' using errcode = '42501'; end if;
    if v_phone is not null then update public.memberships set phone = v_phone where id = m.id; end if;
    return;
  end if;
  if not public.academy_is_live(p_academy) then raise exception 'This academy is not taking new students right now' using errcode = '55000'; end if;
  insert into public.memberships (academy_id, user_id, role, status, phone) values (p_academy, auth.uid(), 'student', 'active', v_phone);
end $$;

-- Suspend, reinstate or remove a student. Staff only; audited.
create function public.set_student_status(p_academy uuid, p_user uuid, p_status public.membership_status) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_status not in ('active', 'suspended', 'removed') then raise exception 'Choose active, suspended or removed' using errcode = '22023'; end if;
  update public.memberships set status = p_status where academy_id = p_academy and user_id = p_user and role = 'student';
  if not found then raise exception 'Student not found' using errcode = 'P0002'; end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'student.' || p_status::text, 'academy', p_academy::text, jsonb_build_object('user_id', p_user));
end $$;

-- ------------------------------------------------------------------ 6. admissions
create table public.admissions (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  course_id uuid references public.courses (id) on delete cascade,     -- null = general enquiry to the academy
  user_id uuid not null references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  phone text not null check (phone ~ '^\+?[0-9 ()-]{7,20}$'),
  message text check (message is null or char_length(message) <= 1000),
  status text not null default 'new' check (status in ('new', 'contacted', 'approved', 'rejected', 'withdrawn')),
  staff_note text check (staff_note is null or char_length(staff_note) <= 500),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger admissions_touch before update on public.admissions for each row execute function public.touch_updated_at();
create index admissions_academy_idx on public.admissions (academy_id, status, created_at desc);
create index admissions_user_idx on public.admissions (user_id, created_at desc);
create unique index admissions_one_open on public.admissions (academy_id, user_id, coalesce(course_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status in ('new', 'contacted');

create function public.submit_admission(p_academy uuid, p_course uuid, p_name text, p_phone text, p_message text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_name text := trim(coalesce(p_name, '')); v_phone text := trim(coalesce(p_phone, '')); v_msg text := nullif(trim(coalesce(p_message, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign in to apply' using errcode = '28000'; end if;
  if char_length(v_name) not between 2 and 120 then raise exception 'Enter your full name' using errcode = '22023'; end if;
  if v_phone !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'Enter a phone or WhatsApp number the academy can reach you on' using errcode = '22023'; end if;
  if v_msg is not null and char_length(v_msg) > 1000 then raise exception 'Keep the message under 1000 characters' using errcode = '22023'; end if;
  if not exists (select 1 from public.academies where id = p_academy and status = 'active' and deleted_at is null and admissions_open) then
    raise exception 'This academy is not taking applications right now' using errcode = '55000';
  end if;
  if not public.academy_is_live(p_academy) then raise exception 'This academy is not taking applications right now' using errcode = '55000'; end if;
  if p_course is not null then
    if not exists (select 1 from public.courses where id = p_course and academy_id = p_academy and status = 'published' and deleted_at is null) then
      raise exception 'Course not found' using errcode = 'P0002';
    end if;
    if exists (select 1 from public.enrollments where course_id = p_course and user_id = auth.uid() and status = 'active') then
      raise exception 'You are already enrolled in this course' using errcode = '23505';
    end if;
  end if;
  if exists (select 1 from public.memberships where academy_id = p_academy and user_id = auth.uid() and role = 'student' and status in ('suspended', 'removed')) then
    raise exception 'You cannot apply to this academy. Contact the academy.' using errcode = '42501';
  end if;
  if (select count(*) from public.admissions where academy_id = p_academy and user_id = auth.uid() and status in ('new', 'contacted')) >= 5 then
    raise exception 'You have several open applications here already. Wait for the academy to reply.' using errcode = '53400';
  end if;
  if exists (select 1 from public.admissions where academy_id = p_academy and user_id = auth.uid() and status in ('new', 'contacted')
             and course_id is not distinct from p_course) then
    raise exception 'You have already applied. The academy will contact you.' using errcode = '23505';
  end if;
  insert into public.admissions (academy_id, course_id, user_id, full_name, phone, message)
  values (p_academy, p_course, auth.uid(), v_name, v_phone, v_msg) returning id into v_id;
  return v_id;
end $$;

create function public.withdraw_admission(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.admissions set status = 'withdrawn' where id = p_id and user_id = auth.uid() and status in ('new', 'contacted');
  if not found then raise exception 'Application not found' using errcode = 'P0002'; end if;
end $$;

-- Staff decide. Approving makes the applicant a student of the academy and enrolls them in the course they asked for.
create function public.decide_admission(p_id uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.admissions%rowtype; v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  select * into a from public.admissions where id = p_id for update;
  if not found or not (public.is_super_admin() or public.is_academy_staff(a.academy_id)) then raise exception 'Application not found' using errcode = 'P0002'; end if;
  if p_status not in ('contacted', 'approved', 'rejected') then raise exception 'Choose contacted, approved or rejected' using errcode = '22023'; end if;
  if a.status in ('approved', 'rejected', 'withdrawn') then raise exception 'This application has already been closed' using errcode = '22023'; end if;
  if v_note is not null and char_length(v_note) > 500 then raise exception 'Keep the note under 500 characters' using errcode = '22023'; end if;
  if p_status = 'approved' then
    if exists (select 1 from public.memberships where academy_id = a.academy_id and user_id = a.user_id and role = 'student' and status in ('suspended', 'removed')) then
      raise exception 'This student is suspended. Reinstate them first.' using errcode = '42501';
    end if;
    insert into public.memberships (academy_id, user_id, role, status, phone) values (a.academy_id, a.user_id, 'student', 'active', a.phone)
      on conflict (academy_id, user_id, role) do update set phone = excluded.phone;
    if a.course_id is not null then perform public.enroll_user(a.course_id, a.user_id); end if;
  end if;
  update public.admissions set status = p_status, staff_note = coalesce(v_note, staff_note),
    decided_by = auth.uid(), decided_at = case when p_status = 'contacted' then null else now() end where id = p_id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), a.academy_id, 'admission.' || p_status, 'admission', p_id::text, jsonb_build_object('course_id', a.course_id, 'applicant', a.user_id));
end $$;

-- ------------------------------------------------------------------ 7. announcements
create table public.academy_announcements (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  course_id uuid references public.courses (id) on delete cascade,    -- null = the whole academy
  title text not null check (char_length(title) between 2 and 140),
  body text not null check (char_length(body) between 2 and 3000),
  pinned boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index academy_announcements_idx on public.academy_announcements (academy_id, pinned desc, created_at desc);

create function public.announcements_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.academy_id is distinct from old.academy_id or new.course_id is distinct from old.course_id) then
    raise exception 'An announcement cannot move' using errcode = '42501';
  end if;
  if new.course_id is not null and not exists (select 1 from public.courses where id = new.course_id and academy_id = new.academy_id) then
    raise exception 'That course does not belong to this academy' using errcode = '22023';
  end if;
  -- Teachers announce to their courses; only the owner and admins address the whole academy.
  if new.course_id is null and not (public.is_super_admin() or public.is_academy_staff(new.academy_id)) then
    raise exception 'Only the owner or an admin can write to the whole academy' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger announcements_guard_trg before insert or update on public.academy_announcements for each row execute function public.announcements_guard();

-- ------------------------------------------------------------------ 8. plan limits
create function public.plan_limit_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_academy uuid; v_max integer; v_used integer; v_what text;
begin
  if public.is_super_admin() then return new; end if;
  if tg_table_name = 'courses' then
    v_academy := new.academy_id; v_what := 'courses';
    select p.max_courses into v_max from public.academy_subscriptions s join public.academy_plans p on p.id = s.plan_id where s.academy_id = v_academy;
    if v_max is null then return new; end if;
    select count(*) into v_used from public.courses where academy_id = v_academy and deleted_at is null and status <> 'archived' and id is distinct from new.id;
  else
    if new.role <> 'instructor' or new.status <> 'active' then return new; end if;
    if tg_op = 'UPDATE' and old.role = 'instructor' and old.status = 'active' then return new; end if;
    v_academy := new.academy_id; v_what := 'teachers';
    select p.max_teachers into v_max from public.academy_subscriptions s join public.academy_plans p on p.id = s.plan_id where s.academy_id = v_academy;
    if v_max is null then return new; end if;
    select count(*) into v_used from public.memberships where academy_id = v_academy and role = 'instructor' and status = 'active' and id is distinct from new.id;
  end if;
  if v_used >= v_max then
    raise exception 'Your plan allows % %. Upgrade your plan to add more.', v_max, v_what using errcode = '53400';
  end if;
  return new;
end $$;
create trigger courses_plan_limit before insert on public.courses for each row execute function public.plan_limit_guard();
create trigger memberships_plan_limit before insert or update on public.memberships for each row execute function public.plan_limit_guard();

-- White-labelling is a plan feature. Everything else the guard did before is kept.
create or replace function public.academies_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_wl boolean;
begin
  if auth.uid() is not null and not public.is_super_admin() then
    -- resubmit_academy() sets a transaction-local flag (migration 11); it is not reachable from a client request.
    if current_setting('app.academy_resubmit', true) = 'on' and old.status in ('needs_info', 'rejected') and new.status = 'pending'
       and new.owner_id is not distinct from old.owner_id and new.status_note is not distinct from old.status_note and new.slug is not distinct from old.slug then
      return new;
    end if;
    if new.status is distinct from old.status or new.owner_id is distinct from old.owner_id
       or new.status_note is distinct from old.status_note or new.slug is distinct from old.slug then
      raise exception 'Only a platform administrator can change academy status, owner or web address' using errcode = '42501';
    end if;
    if new.hide_platform_brand and not old.hide_platform_brand then
      select p.white_label into v_wl from public.academy_subscriptions s join public.academy_plans p on p.id = s.plan_id where s.academy_id = new.id;
      if not coalesce(v_wl, true) then raise exception 'White-labelling is not part of your plan. Upgrade to remove the platform branding.' using errcode = '42501'; end if;
    end if;
  end if;
  return new;
end $$;

-- ------------------------------------------------------------------ 9. RLS and grants
alter table public.academy_plans enable row level security;
alter table public.academy_subscriptions enable row level security;
alter table public.academy_invoices enable row level security;
alter table public.admissions enable row level security;
alter table public.academy_announcements enable row level security;

create policy academy_plans_read on public.academy_plans for select to anon, authenticated using (is_active or public.is_super_admin());
create policy academy_plans_write on public.academy_plans for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());
create policy subscriptions_read on public.academy_subscriptions for select to authenticated using (public.is_super_admin() or public.is_academy_staff(academy_id));
create policy invoices_read on public.academy_invoices for select to authenticated using (public.is_super_admin() or public.is_academy_staff(academy_id));
create policy admissions_read on public.admissions for select to authenticated using (user_id = auth.uid() or public.is_super_admin() or public.is_academy_staff(academy_id));
create policy announcements_read on public.academy_announcements for select to authenticated
  using (public.is_super_admin() or public.is_academy_teacher(academy_id)
         or (public.is_academy_student(academy_id) and (course_id is null or public.is_enrolled(course_id))));
create policy announcements_insert on public.academy_announcements for insert to authenticated
  with check (created_by = auth.uid() and public.is_academy_teacher(academy_id));
create policy announcements_update on public.academy_announcements for update to authenticated
  using (public.is_academy_teacher(academy_id) and (created_by = auth.uid() or public.is_academy_staff(academy_id)))
  with check (public.is_academy_teacher(academy_id));
create policy announcements_delete on public.academy_announcements for delete to authenticated
  using (public.is_academy_teacher(academy_id) and (created_by = auth.uid() or public.is_academy_staff(academy_id)));

revoke all on public.academy_plans, public.academy_subscriptions, public.academy_invoices, public.admissions, public.academy_announcements from anon, authenticated;
grant select on public.academy_plans to anon;
grant select, insert, update, delete on public.academy_plans to authenticated;
grant select on public.academy_subscriptions, public.academy_invoices, public.admissions to authenticated; -- writes only through functions
grant select, insert, update, delete on public.academy_announcements to authenticated;

revoke execute on function public.join_academy(uuid, text), public.set_student_status(uuid, uuid, public.membership_status),
  public.submit_admission(uuid, uuid, text, text, text), public.withdraw_admission(uuid), public.decide_admission(uuid, text, text),
  public.enroll_in_course(uuid) from public, anon;
grant execute on function public.join_academy(uuid, text), public.set_student_status(uuid, uuid, public.membership_status),
  public.submit_admission(uuid, uuid, text, text, text), public.withdraw_admission(uuid), public.decide_admission(uuid, text, text),
  public.enroll_in_course(uuid) to authenticated;

-- ------------------------------------------------------------------ 10. the academy pays: invoices, plan changes
create function public.create_academy_invoice(p_academy uuid, p_months integer default 1) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.academy_subscriptions%rowtype; p public.academy_plans%rowtype; v_id uuid; v_start date; v_months integer := coalesce(p_months, 1);
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_academy_role(p_academy, array['academy_owner']::public.membership_role[])) then
    raise exception 'Only the academy owner can pay for the plan' using errcode = '42501';
  end if;
  if v_months not between 1 and 12 then raise exception 'Choose 1 to 12 months' using errcode = '22023'; end if;
  select * into v_id from (select id from public.academy_invoices where academy_id = p_academy and status in ('open', 'submitted')) x;
  if v_id is not null then return v_id; end if;
  select * into s from public.academy_subscriptions where academy_id = p_academy;
  if not found then raise exception 'This academy has no plan yet' using errcode = 'P0002'; end if;
  select * into p from public.academy_plans where id = s.plan_id;
  if p.price_paisa <= 0 then raise exception 'This plan has no monthly fee' using errcode = '22023'; end if;
  -- Billing starts after whatever is already paid for, or after the trial.
  v_start := greatest(coalesce(s.paid_through, s.trial_ends_at, now()), now())::date;
  insert into public.academy_invoices (academy_id, plan_id, plan_name, period_start, period_end, amount_paisa, created_by)
  values (p_academy, p.id, p.name, v_start, (v_start + make_interval(months => v_months))::date, p.price_paisa * v_months, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

create function public.submit_invoice_payment(p_invoice uuid, p_method text, p_reference text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.academy_invoices%rowtype; v_ref text := trim(coalesce(p_reference, '')); v_norm text;
begin
  select * into i from public.academy_invoices where id = p_invoice for update;
  if not found or not public.has_academy_role(i.academy_id, array['academy_owner']::public.membership_role[]) then
    raise exception 'Invoice not found' using errcode = 'P0002';
  end if;
  if i.status not in ('open') then raise exception 'This invoice is not waiting for payment' using errcode = '22023'; end if;
  if not exists (select 1 from public.payment_methods where code = p_method and is_active) then raise exception 'Choose one of the payment methods shown' using errcode = '22023'; end if;
  v_norm := upper(regexp_replace(v_ref, '[^A-Za-z0-9]', '', 'g'));
  if char_length(v_ref) < 4 or char_length(v_norm) < 4 then raise exception 'Enter the transaction ID from your payment' using errcode = '22023'; end if;
  if p_note is not null and char_length(p_note) > 500 then raise exception 'Keep the note under 500 characters' using errcode = '22023'; end if;
  if exists (select 1 from public.academy_invoices where reference_norm = v_norm and status in ('submitted', 'paid') and id <> i.id)
     or exists (select 1 from public.payments where reference_norm = v_norm and status in ('submitted', 'under_review', 'approved', 'refunded')) then
    raise exception 'That transaction ID has already been used' using errcode = '23505';
  end if;
  update public.academy_invoices set status = 'submitted', method_code = p_method, reference = v_ref, reference_norm = v_norm,
    payer_note = nullif(trim(coalesce(p_note, '')), ''), submitted_at = now(), review_note = null where id = i.id;
end $$;

-- A platform administrator confirms the money arrived (approve) or sends it back (reject, with a note).
create function public.review_invoice(p_invoice uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.academy_invoices%rowtype; v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not public.is_super_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into i from public.academy_invoices where id = p_invoice for update;
  if not found then raise exception 'Invoice not found' using errcode = 'P0002'; end if;
  if i.status <> 'submitted' then raise exception 'Only a submitted payment can be reviewed' using errcode = '22023'; end if;
  if not p_approve and (v_note is null or char_length(v_note) < 3) then raise exception 'Say why, so the academy can fix it' using errcode = '22023'; end if;
  if p_approve then
    update public.academy_invoices set status = 'paid', paid_at = now(), reviewed_by = auth.uid(), review_note = v_note where id = i.id;
    update public.academy_subscriptions set status = 'active', plan_id = i.plan_id, paid_through = i.period_end::timestamptz where academy_id = i.academy_id;
  else
    update public.academy_invoices set status = 'open', reviewed_by = auth.uid(), review_note = v_note, reference = null, reference_norm = null, submitted_at = null where id = i.id;
  end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), i.academy_id, case when p_approve then 'invoice.paid' else 'invoice.rejected' end, 'invoice', i.id::text,
          jsonb_build_object('code', i.code, 'amount_paisa', i.amount_paisa, 'note', v_note));
end $$;

create function public.void_invoice(p_invoice uuid, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  update public.academy_invoices set status = 'void', review_note = nullif(trim(coalesce(p_note, '')), ''), reviewed_by = auth.uid()
    where id = p_invoice and status in ('open', 'submitted');
  if not found then raise exception 'Only an unpaid invoice can be voided' using errcode = '22023'; end if;
end $$;

-- Change plan. The owner may move to any active plan the academy fits; a platform administrator may move it anywhere.
create function public.set_academy_plan(p_academy uuid, p_plan uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.academy_plans%rowtype; v_courses integer; v_teachers integer; v_super boolean := public.is_super_admin();
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (v_super or public.has_academy_role(p_academy, array['academy_owner']::public.membership_role[])) then
    raise exception 'Only the academy owner can change the plan' using errcode = '42501';
  end if;
  select * into p from public.academy_plans where id = p_plan and (is_active or v_super);
  if not found then raise exception 'Plan not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.academy_invoices where academy_id = p_academy and status in ('open', 'submitted')) and not v_super then
    raise exception 'Settle or cancel the open invoice before changing plan' using errcode = '22023';
  end if;
  select count(*) into v_courses from public.courses where academy_id = p_academy and deleted_at is null and status <> 'archived';
  select count(*) into v_teachers from public.memberships where academy_id = p_academy and role = 'instructor' and status = 'active';
  if p.max_courses is not null and v_courses > p.max_courses and not v_super then
    raise exception '% allows % courses and you have %. Archive some first.', p.name, p.max_courses, v_courses using errcode = '22023';
  end if;
  if p.max_teachers is not null and v_teachers > p.max_teachers and not v_super then
    raise exception '% allows % teachers and you have %. Remove some first.', p.name, p.max_teachers, v_teachers using errcode = '22023';
  end if;
  update public.academy_subscriptions set plan_id = p_plan where academy_id = p_academy;
  if not p.white_label then update public.academies set hide_platform_brand = false where id = p_academy and hide_platform_brand; end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'subscription.plan', 'academy', p_academy::text, jsonb_build_object('plan', p.code));
end $$;

-- A platform administrator comps time: extends the trial, or the paid period for an academy that is already paying.
create function public.extend_academy_subscription(p_academy uuid, p_days integer, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.academy_subscriptions%rowtype;
begin
  if not public.is_super_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_days not between 1 and 730 then raise exception 'Choose 1 to 730 days' using errcode = '22023'; end if;
  select * into s from public.academy_subscriptions where academy_id = p_academy for update;
  if not found then raise exception 'This academy has no plan yet' using errcode = 'P0002'; end if;
  if s.status = 'trialing' then
    update public.academy_subscriptions set trial_ends_at = greatest(coalesce(trial_ends_at, now()), now()) + make_interval(days => p_days),
      note = nullif(trim(coalesce(p_note, '')), '') where academy_id = p_academy;
  else
    update public.academy_subscriptions set paid_through = greatest(coalesce(paid_through, now()), now()) + make_interval(days => p_days),
      note = nullif(trim(coalesce(p_note, '')), '') where academy_id = p_academy;
  end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'subscription.extended', 'academy', p_academy::text, jsonb_build_object('days', p_days, 'note', nullif(trim(coalesce(p_note, '')), '')));
end $$;

revoke execute on function public.create_academy_invoice(uuid, integer), public.submit_invoice_payment(uuid, text, text, text),
  public.review_invoice(uuid, boolean, text), public.void_invoice(uuid, text), public.set_academy_plan(uuid, uuid),
  public.extend_academy_subscription(uuid, integer, text) from public, anon;
grant execute on function public.create_academy_invoice(uuid, integer), public.submit_invoice_payment(uuid, text, text, text),
  public.review_invoice(uuid, boolean, text), public.void_invoice(uuid, text), public.set_academy_plan(uuid, uuid),
  public.extend_academy_subscription(uuid, integer, text) to authenticated;

-- ------------------------------------------------------------------ 11. what the dashboards read
-- The public face of an academy: only what it chose to publish, plus a few counts. Null when the academy is not live.
create function public.academy_storefront(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.academies%rowtype; v_wl boolean; v_live boolean;
begin
  select * into a from public.academies where slug = lower(coalesce(p_slug, '')) and status = 'active' and deleted_at is null;
  if not found then return null; end if;
  select coalesce(p.white_label, false) into v_wl from public.academy_subscriptions s join public.academy_plans p on p.id = s.plan_id where s.academy_id = a.id;
  v_live := public.academy_is_live(a.id);
  return jsonb_build_object(
    'id', a.id, 'slug', a.slug, 'name', a.name, 'tagline', a.tagline, 'description', a.description, 'welcome_message', a.welcome_message,
    'logo_url', a.logo_url, 'cover_url', a.cover_url, 'brand_color', a.brand_color, 'accent_color', a.accent_color,
    'contact_email', a.contact_email, 'contact_whatsapp', a.contact_whatsapp, 'website_url', a.website_url,
    'facebook_url', a.facebook_url, 'youtube_url', a.youtube_url, 'instagram_url', a.instagram_url, 'city', a.city, 'country', a.country,
    'accepting', a.admissions_open and v_live,
    'show_brand', not (a.hide_platform_brand and coalesce(v_wl, true)),
    'courses', (select count(*) from public.courses c where c.academy_id = a.id and c.status = 'published' and c.deleted_at is null),
    'students', (select count(*) from public.memberships m where m.academy_id = a.id and m.role = 'student' and m.status = 'active'),
    'teachers', (select count(*) from public.memberships m where m.academy_id = a.id and m.role = 'instructor' and m.status = 'active'));
end $$;
revoke all on function public.academy_storefront(text) from public;
grant execute on function public.academy_storefront(text) to anon, authenticated;

-- The academy's own dashboard numbers. Teachers see them too; money and contact details stay with the owner and admins.
create function public.academy_overview(p_academy uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not (public.is_super_admin() or public.is_academy_teacher(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select jsonb_build_object(
    'students', (select count(*) from public.memberships where academy_id = p_academy and role = 'student' and status = 'active'),
    'students_suspended', (select count(*) from public.memberships where academy_id = p_academy and role = 'student' and status in ('suspended', 'removed')),
    'teachers', (select count(*) from public.memberships where academy_id = p_academy and role = 'instructor' and status = 'active'),
    'courses_published', (select count(*) from public.courses where academy_id = p_academy and deleted_at is null and status = 'published'),
    'courses_draft', (select count(*) from public.courses where academy_id = p_academy and deleted_at is null and status = 'draft'),
    'enrollments', (select count(*) from public.enrollments e join public.courses c on c.id = e.course_id where c.academy_id = p_academy and e.status = 'active'),
    'active_learners_7d', (select count(distinct lp.user_id) from public.lesson_progress lp join public.courses c on c.id = lp.course_id
                           where c.academy_id = p_academy and lp.updated_at > now() - interval '7 days'),
    'lessons_done_30d', (select count(*) from public.lesson_progress lp join public.courses c on c.id = lp.course_id
                         where c.academy_id = p_academy and lp.completed_at > now() - interval '30 days'),
    'certificates', (select count(*) from public.certificates where academy_id = p_academy and revoked_at is null),
    'admissions_new', (select count(*) from public.admissions where academy_id = p_academy and status = 'new'),
    'submissions_waiting', (select count(*) from public.assignment_submissions s join public.courses c on c.id = s.course_id
                            where c.academy_id = p_academy and s.graded_at is null),
    'questions_waiting', (select count(*) from public.lesson_questions q join public.courses c on c.id = q.course_id
                          where c.academy_id = p_academy and q.hidden_at is null
                            and not exists (select 1 from public.lesson_answers a where a.question_id = q.id and a.is_teacher and a.hidden_at is null)),
    'series', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'n', coalesce(x.n, 0)) order by d.day), '[]'::jsonb)
               from (select (current_date - g)::date as day from generate_series(0, 13) g) d
               left join (select e.enrolled_at::date as day, count(*) n from public.enrollments e join public.courses c on c.id = e.course_id
                          where c.academy_id = p_academy and e.enrolled_at > current_date - 14 group by 1) x on x.day = d.day))
  into r;
  return r;
end $$;

create function public.academy_course_stats(p_academy uuid)
returns table (course_id uuid, slug text, title text, status public.course_status, enrollment_mode text, fee_paisa integer, fee_period text,
               seats integer, lesson_count integer, enrolled integer, certificate_count integer, pending_admissions integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.is_academy_teacher(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select c.id, c.slug, c.title, c.status, c.enrollment_mode, c.fee_paisa, c.fee_period, c.seats,
    (select count(*)::integer from public.lessons l where l.course_id = c.id),
    (select count(*)::integer from public.enrollments e where e.course_id = c.id and e.status = 'active'),
    (select count(*)::integer from public.certificates x where x.course_id = c.id and x.revoked_at is null),
    (select count(*)::integer from public.admissions a where a.course_id = c.id and a.status in ('new', 'contacted'))
  from public.courses c where c.academy_id = p_academy and c.deleted_at is null order by c.created_at desc;
end $$;

-- The student roster, with how each is getting on. Owner and admins only: it carries email and phone.
create function public.academy_students(p_academy uuid)
returns table (user_id uuid, full_name text, email text, gender text, country text, phone text, status public.membership_status,
               joined_at timestamptz, course_count integer, lessons_done integer, last_active timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select m.user_id, p.full_name, u.email::text, p.gender, p.country, m.phone, m.status, m.created_at,
    (select count(*)::integer from public.enrollments e join public.courses c on c.id = e.course_id
       where c.academy_id = p_academy and e.user_id = m.user_id and e.status = 'active'),
    (select count(*)::integer from public.lesson_progress lp join public.courses c on c.id = lp.course_id
       where c.academy_id = p_academy and lp.user_id = m.user_id and lp.completed_at is not null),
    (select max(lp.updated_at) from public.lesson_progress lp join public.courses c on c.id = lp.course_id
       where c.academy_id = p_academy and lp.user_id = m.user_id)
  from public.memberships m
  left join public.profiles p on p.id = m.user_id
  left join auth.users u on u.id = m.user_id
  where m.academy_id = p_academy and m.role = 'student'
  order by m.created_at desc;
end $$;

-- The people who run the academy: owner, administrators and teachers, with the email they signed up with. Owner and admins only.
create function public.academy_team(p_academy uuid)
returns table (user_id uuid, full_name text, email text, role public.membership_role, status public.membership_status, joined_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select m.user_id, p.full_name, u.email::text, m.role, m.status, m.created_at
  from public.memberships m
  left join public.profiles p on p.id = m.user_id
  left join auth.users u on u.id = m.user_id
  where m.academy_id = p_academy and m.role in ('academy_owner', 'academy_admin', 'instructor') and m.status in ('active', 'suspended')
  order by case m.role when 'academy_owner' then 0 when 'academy_admin' then 1 else 2 end, m.created_at;
end $$;

-- What happened lately, for one academy (owner/admins) or across the platform (platform administrators, p_academy null).
create function public.academy_activity(p_academy uuid default null, p_limit integer default 40)
returns table (happened_at timestamptz, kind text, academy_id uuid, academy_name text, summary text)
language plpgsql stable security definer set search_path = '' as $$
declare v_limit integer := greatest(1, least(coalesce(p_limit, 40), 200));
begin
  if p_academy is null then
    if not public.is_super_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  elsif not (public.is_super_admin() or public.is_academy_staff(p_academy)) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
  select * from (
    (select e.enrolled_at, 'enrolled'::text, c.academy_id, a.name,
            coalesce(nullif(pr.full_name, ''), 'A student') || ' enrolled in ' || c.title
     from public.enrollments e join public.courses c on c.id = e.course_id join public.academies a on a.id = c.academy_id
     left join public.profiles pr on pr.id = e.user_id
     where (p_academy is null or c.academy_id = p_academy) order by e.enrolled_at desc limit v_limit)
    union all
    (select m.created_at, 'joined'::text, m.academy_id, a.name, coalesce(nullif(pr.full_name, ''), 'A student') || ' joined the academy'
     from public.memberships m join public.academies a on a.id = m.academy_id left join public.profiles pr on pr.id = m.user_id
     where m.role = 'student' and (p_academy is null or m.academy_id = p_academy) order by m.created_at desc limit v_limit)
    union all
    (select d.created_at, 'admission'::text, d.academy_id, a.name,
            d.full_name || ' applied' || coalesce(' for ' || c.title, ' to the academy')
     from public.admissions d join public.academies a on a.id = d.academy_id left join public.courses c on c.id = d.course_id
     where (p_academy is null or d.academy_id = p_academy) order by d.created_at desc limit v_limit)
    union all
    (select c.published_at, 'course'::text, c.academy_id, a.name, c.title || ' was published'
     from public.courses c join public.academies a on a.id = c.academy_id
     where c.published_at is not null and (p_academy is null or c.academy_id = p_academy) order by c.published_at desc limit v_limit)
    union all
    (select x.issued_at, 'certificate'::text, x.academy_id, a.name, x.recipient_name || ' earned a certificate in ' || x.course_title
     from public.certificates x join public.academies a on a.id = x.academy_id
     where (p_academy is null or x.academy_id = p_academy) order by x.issued_at desc limit v_limit)
    union all
    (select i.paid_at, 'invoice'::text, i.academy_id, a.name, 'Invoice ' || i.code || ' was paid'
     from public.academy_invoices i join public.academies a on a.id = i.academy_id
     where i.status = 'paid' and (p_academy is null or i.academy_id = p_academy) order by i.paid_at desc limit v_limit)
    union all
    (select a.created_at, 'academy'::text, a.id, a.name, a.name || ' registered'
     from public.academies a where p_academy is null order by a.created_at desc limit v_limit)
  ) feed(happened_at, kind, academy_id, academy_name, summary)
  order by feed.happened_at desc limit v_limit;
end $$;

-- Billing page data: the plan, what it allows, what is used, and the open invoice.
create function public.academy_billing(p_academy uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.academy_subscriptions%rowtype; p public.academy_plans%rowtype; v_inv public.academy_invoices%rowtype;
begin
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into s from public.academy_subscriptions where academy_id = p_academy;
  if not found then return null; end if;
  select * into p from public.academy_plans where id = s.plan_id;
  select * into v_inv from public.academy_invoices where academy_id = p_academy and status in ('open', 'submitted');
  return jsonb_build_object(
    'state', public.academy_billing_state(p_academy), 'status', s.status, 'trial_ends_at', s.trial_ends_at, 'paid_through', s.paid_through,
    'plan', jsonb_build_object('id', p.id, 'code', p.code, 'name', p.name, 'price_paisa', p.price_paisa, 'max_courses', p.max_courses,
                               'max_teachers', p.max_teachers, 'max_students', p.max_students, 'white_label', p.white_label),
    'usage', jsonb_build_object(
      'courses', (select count(*) from public.courses where academy_id = p_academy and deleted_at is null and status <> 'archived'),
      'teachers', (select count(*) from public.memberships where academy_id = p_academy and role = 'instructor' and status = 'active'),
      'students', (select count(*) from public.memberships where academy_id = p_academy and role = 'student' and status = 'active')),
    'invoice', case when v_inv.id is null then null else jsonb_build_object(
      'id', v_inv.id, 'code', v_inv.code, 'status', v_inv.status, 'amount_paisa', v_inv.amount_paisa, 'plan_name', v_inv.plan_name,
      'period_start', v_inv.period_start, 'period_end', v_inv.period_end, 'review_note', v_inv.review_note) end);
end $$;

-- ------------------------------------------------------------------ 12. the platform's own view (super admins only)
create function public.platform_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not public.is_super_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select jsonb_build_object(
    'academies', jsonb_build_object(
      'total', (select count(*) from public.academies where deleted_at is null),
      'active', (select count(*) from public.academies where deleted_at is null and status = 'active'),
      'pending', (select count(*) from public.academies where deleted_at is null and status in ('pending', 'needs_info')),
      'new_30d', (select count(*) from public.academies where deleted_at is null and created_at > now() - interval '30 days')),
    'billing', jsonb_build_object(
      'trial', (select count(*) from public.academies a where a.deleted_at is null and a.status = 'active' and public.academy_billing_state(a.id) = 'trial'),
      'paying', (select count(*) from public.academy_subscriptions s join public.academies a on a.id = s.academy_id
                 where a.deleted_at is null and a.status = 'active' and s.status = 'active' and public.academy_billing_state(a.id) in ('active', 'grace')),
      'lapsed', (select count(*) from public.academies a where a.deleted_at is null and a.status = 'active' and public.academy_billing_state(a.id) = 'lapsed'),
      'mrr_paisa', (select coalesce(sum(p.price_paisa), 0) from public.academy_subscriptions s join public.academy_plans p on p.id = s.plan_id
                    join public.academies a on a.id = s.academy_id
                    where a.deleted_at is null and a.status = 'active' and s.status = 'active' and public.academy_billing_state(a.id) in ('active', 'grace')),
      'collected_30d_paisa', (select coalesce(sum(amount_paisa), 0) from public.academy_invoices where status = 'paid' and paid_at > now() - interval '30 days'),
      'awaiting_review', (select count(*) from public.academy_invoices where status = 'submitted'),
      'unpaid_paisa', (select coalesce(sum(amount_paisa), 0) from public.academy_invoices where status in ('open', 'submitted'))),
    'learning', jsonb_build_object(
      'students', (select count(distinct m.user_id) from public.memberships m join public.academies a on a.id = m.academy_id
                   where m.role = 'student' and m.status = 'active' and a.deleted_at is null),
      'enrollments', (select count(*) from public.enrollments where status = 'active'),
      'courses_published', (select count(*) from public.courses where deleted_at is null and status = 'published'),
      'admissions_new', (select count(*) from public.admissions where status = 'new'),
      'certificates', (select count(*) from public.certificates where revoked_at is null)),
    'series', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'n', coalesce(x.n, 0)) order by d.day), '[]'::jsonb)
               from (select (current_date - g)::date as day from generate_series(0, 13) g) d
               left join (select enrolled_at::date as day, count(*) n from public.enrollments where enrolled_at > current_date - 14 group by 1) x on x.day = d.day))
  into r;
  return r;
end $$;

create function public.platform_academies()
returns table (id uuid, slug text, name text, status public.academy_status, created_at timestamptz, owner_name text, owner_email text,
               city text, country text, plan_code text, plan_name text, plan_price_paisa integer, billing_state text,
               trial_ends_at timestamptz, paid_through timestamptz, students integer, teachers integer, courses_published integer,
               courses_total integer, enrollments integer, admissions_new integer, last_active timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select a.id, a.slug, a.name, a.status, a.created_at, op.full_name, ou.email::text, a.city, a.country, p.code, p.name, p.price_paisa,
    public.academy_billing_state(a.id), s.trial_ends_at, s.paid_through,
    (select count(*)::integer from public.memberships m where m.academy_id = a.id and m.role = 'student' and m.status = 'active'),
    (select count(*)::integer from public.memberships m where m.academy_id = a.id and m.role = 'instructor' and m.status = 'active'),
    (select count(*)::integer from public.courses c where c.academy_id = a.id and c.deleted_at is null and c.status = 'published'),
    (select count(*)::integer from public.courses c where c.academy_id = a.id and c.deleted_at is null),
    (select count(*)::integer from public.enrollments e join public.courses c on c.id = e.course_id where c.academy_id = a.id and e.status = 'active'),
    (select count(*)::integer from public.admissions d where d.academy_id = a.id and d.status = 'new'),
    greatest(
      (select max(e.enrolled_at) from public.enrollments e join public.courses c on c.id = e.course_id where c.academy_id = a.id),
      (select max(lp.updated_at) from public.lesson_progress lp join public.courses c on c.id = lp.course_id where c.academy_id = a.id),
      (select max(d.created_at) from public.admissions d where d.academy_id = a.id),
      a.updated_at)
  from public.academies a
  left join public.academy_subscriptions s on s.academy_id = a.id
  left join public.academy_plans p on p.id = s.plan_id
  left join public.profiles op on op.id = a.owner_id
  left join auth.users ou on ou.id = a.owner_id
  where a.deleted_at is null
  order by a.created_at desc;
end $$;

revoke execute on function public.academy_storefront(text) from public;
grant execute on function public.academy_storefront(text) to anon, authenticated;
revoke execute on function public.academy_overview(uuid), public.academy_course_stats(uuid), public.academy_students(uuid), public.academy_team(uuid),
  public.academy_activity(uuid, integer), public.academy_billing(uuid), public.platform_overview(), public.platform_academies() from public, anon;
grant execute on function public.academy_overview(uuid), public.academy_course_stats(uuid), public.academy_students(uuid), public.academy_team(uuid),
  public.academy_activity(uuid, integer), public.academy_billing(uuid), public.platform_overview(), public.platform_academies() to authenticated;


-- ===== 20261116000026_smart_admission.sql =====
-- Migration 26: smart admission. A guided application (WhatsApp check, student details, course and timing, review) that
-- replaces the one-box "apply" form.
--
-- What changes:
--   * phone_verifications / verified_phones: a one-time code is sent to the applicant's WhatsApp number and checked here.
--     The database never sees the code, only a keyed hash made by the server (a six-digit code would be guessable from a plain
--     hash). A person gets 5 codes an hour, one a minute, and 5 tries per code. Nobody can write verified_phones directly, so a
--     number can only become "verified" by passing check_phone_verification.
--   * admissions.details: the extra answers the wizard collects (father's name, gender, date of birth, country, city, language,
--     class days, preferred time, profession, fee understanding). Cleaned and size-limited by clean_admission_details.
--   * admissions.whatsapp_verified: true when the number on the application is one this person has verified.
--   * submit_admission gets an optional p_details argument. Old five-argument calls keep working.
-- Adds tables, columns and functions; replaces one function; deletes no data. Safe to run once, after migration 25.

-- ------------------------------------------------------------------ 1. phone verification
create table public.phone_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  attempts integer not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index phone_verifications_user_idx on public.phone_verifications (user_id, created_at desc);
alter table public.phone_verifications enable row level security;   -- no policy: only the functions below read or write it
revoke all on public.phone_verifications from anon, authenticated;

create table public.verified_phones (
  user_id uuid not null references auth.users (id) on delete cascade,
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  verified_at timestamptz not null default now(),
  primary key (user_id, phone)
);
alter table public.verified_phones enable row level security;
create policy verified_phones_own on public.verified_phones for select to authenticated using (user_id = auth.uid());
revoke all on public.verified_phones from anon, authenticated;
grant select on public.verified_phones to authenticated;           -- writes only through check_phone_verification

create function public.start_phone_verification(p_phone text, p_code_hash text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in to continue' using errcode = '28000'; end if;
  if p_phone is null or p_phone !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'Enter the number with its country code, for example +923001234567' using errcode = '22023'; end if;
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' then raise exception 'Could not prepare a code' using errcode = '22023'; end if;
  if exists (select 1 from public.phone_verifications where user_id = auth.uid() and created_at > now() - interval '1 minute') then
    raise exception 'Wait a minute before asking for another code' using errcode = '55000';
  end if;
  if (select count(*) from public.phone_verifications where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many codes requested. Try again in an hour.' using errcode = '53400';
  end if;
  update public.phone_verifications set consumed_at = now() where user_id = auth.uid() and phone = p_phone and consumed_at is null;
  insert into public.phone_verifications (user_id, phone, code_hash, expires_at) values (auth.uid(), p_phone, p_code_hash, now() + interval '10 minutes');
end $$;

-- true = the number is now verified for this person; false = wrong code (the attempt is counted).
create function public.check_phone_verification(p_phone text, p_code_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v public.phone_verifications%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in to continue' using errcode = '28000'; end if;
  select * into v from public.phone_verifications
   where user_id = auth.uid() and phone = p_phone and consumed_at is null and expires_at > now()
   order by created_at desc limit 1 for update;
  if not found then raise exception 'That code has expired. Ask for a new one.' using errcode = '22023'; end if;
  if v.attempts >= 5 then
    raise exception 'Too many wrong tries. Ask for a new code.' using errcode = '53400';
  end if;
  if v.code_hash = p_code_hash then
    update public.phone_verifications set consumed_at = now(), attempts = attempts + 1 where id = v.id;
    insert into public.verified_phones (user_id, phone) values (auth.uid(), v.phone) on conflict (user_id, phone) do update set verified_at = now();
    return true;
  end if;
  update public.phone_verifications set attempts = attempts + 1 where id = v.id;
  return false;
end $$;

-- ------------------------------------------------------------------ 2. what the wizard collects
alter table public.admissions
  add column details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and pg_column_size(details) < 4000),
  add column whatsapp_verified boolean not null default false;

create function public.clean_admission_details(p jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  r jsonb := '{}'::jsonb;
  v text;
  d text;
  days text[] := array['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  picked jsonb := '[]'::jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return r; end if;

  v := nullif(trim(coalesce(p ->> 'father_name', '')), '');
  if v is not null then
    if char_length(v) > 120 then raise exception 'Keep the father''s name under 120 characters' using errcode = '22023'; end if;
    r := r || jsonb_build_object('father_name', v);
  end if;

  v := nullif(trim(coalesce(p ->> 'gender', '')), '');
  if v is not null then
    if v not in ('male', 'female') then raise exception 'Choose male or female' using errcode = '22023'; end if;
    r := r || jsonb_build_object('gender', v);
  end if;

  v := nullif(trim(coalesce(p ->> 'date_of_birth', '')), '');
  if v is not null then
    if v !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Enter the date of birth as day, month and year' using errcode = '22023'; end if;
    begin
      if v::date > current_date or v::date < date '1900-01-01' then raise exception 'x'; end if;
    exception when others then raise exception 'Enter a real date of birth' using errcode = '22023';
    end;
    r := r || jsonb_build_object('date_of_birth', v);
  end if;

  v := nullif(trim(coalesce(p ->> 'country', '')), '');
  if v is not null then
    if v !~ '^[A-Z]{2}$' then raise exception 'Choose the country' using errcode = '22023'; end if;
    r := r || jsonb_build_object('country', v);
  end if;

  v := nullif(trim(coalesce(p ->> 'city', '')), '');
  if v is not null then
    if char_length(v) > 80 then raise exception 'Keep the city under 80 characters' using errcode = '22023'; end if;
    r := r || jsonb_build_object('city', v);
  end if;

  v := nullif(trim(coalesce(p ->> 'language', '')), '');
  if v is not null then
    if v not in ('urdu', 'english', 'arabic', 'hindi', 'bangla', 'pashto', 'sindhi', 'punjabi') then raise exception 'Choose a teaching language from the list' using errcode = '22023'; end if;
    r := r || jsonb_build_object('language', v);
  end if;

  if jsonb_typeof(p -> 'class_days') = 'array' then
    for d in select lower(x) from jsonb_array_elements_text(p -> 'class_days') x loop
      if not (d = any (days)) then raise exception 'Choose class days from Monday to Sunday' using errcode = '22023'; end if;
      if not picked @> to_jsonb(d) then picked := picked || to_jsonb(d); end if;
    end loop;
    if jsonb_array_length(picked) > 0 then r := r || jsonb_build_object('class_days', picked); end if;
  end if;

  v := nullif(trim(coalesce(p ->> 'preferred_time', '')), '');
  if v is not null then
    if v !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'Choose a class time' using errcode = '22023'; end if;
    r := r || jsonb_build_object('preferred_time', v);
  end if;

  v := nullif(trim(coalesce(p ->> 'profession', '')), '');
  if v is not null then
    if char_length(v) > 80 then raise exception 'Keep the profession under 80 characters' using errcode = '22023'; end if;
    r := r || jsonb_build_object('profession', v);
  end if;

  v := nullif(trim(coalesce(p ->> 'fee_choice', '')), '');
  if v is not null then
    if v not in ('agree', 'group_class', 'discuss') then raise exception 'Choose one of the fee options' using errcode = '22023'; end if;
    r := r || jsonb_build_object('fee_choice', v);
  end if;

  return r;
end $$;

-- ------------------------------------------------------------------ 3. submit_admission, with the extra answers
drop function public.submit_admission(uuid, uuid, text, text, text);

create function public.submit_admission(p_academy uuid, p_course uuid, p_name text, p_phone text, p_message text default null, p_details jsonb default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_name text := trim(coalesce(p_name, ''));
  v_phone text := trim(coalesce(p_phone, ''));
  v_msg text := nullif(trim(coalesce(p_message, '')), '');
  v_details jsonb := public.clean_admission_details(p_details);
  v_verified boolean;
begin
  if auth.uid() is null then raise exception 'Sign in to apply' using errcode = '28000'; end if;
  if char_length(v_name) not between 2 and 120 then raise exception 'Enter your full name' using errcode = '22023'; end if;
  if v_phone !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'Enter a phone or WhatsApp number the academy can reach you on' using errcode = '22023'; end if;
  if v_msg is not null and char_length(v_msg) > 1000 then raise exception 'Keep the message under 1000 characters' using errcode = '22023'; end if;
  if not exists (select 1 from public.academies where id = p_academy and status = 'active' and deleted_at is null and admissions_open) then
    raise exception 'This academy is not taking applications right now' using errcode = '55000';
  end if;
  if not public.academy_is_live(p_academy) then raise exception 'This academy is not taking applications right now' using errcode = '55000'; end if;
  if p_course is not null then
    if not exists (select 1 from public.courses where id = p_course and academy_id = p_academy and status = 'published' and deleted_at is null) then
      raise exception 'Course not found' using errcode = 'P0002';
    end if;
    if exists (select 1 from public.enrollments where course_id = p_course and user_id = auth.uid() and status = 'active') then
      raise exception 'You are already enrolled in this course' using errcode = '23505';
    end if;
  end if;
  if exists (select 1 from public.memberships where academy_id = p_academy and user_id = auth.uid() and role = 'student' and status in ('suspended', 'removed')) then
    raise exception 'You cannot apply to this academy. Contact the academy.' using errcode = '42501';
  end if;
  if (select count(*) from public.admissions where academy_id = p_academy and user_id = auth.uid() and status in ('new', 'contacted')) >= 5 then
    raise exception 'You have several open applications here already. Wait for the academy to reply.' using errcode = '53400';
  end if;
  if exists (select 1 from public.admissions where academy_id = p_academy and user_id = auth.uid() and status in ('new', 'contacted')
             and course_id is not distinct from p_course) then
    raise exception 'You have already applied. The academy will contact you.' using errcode = '23505';
  end if;
  v_verified := exists (select 1 from public.verified_phones
                         where user_id = auth.uid() and phone = '+' || regexp_replace(v_phone, '[^0-9]', '', 'g'));
  insert into public.admissions (academy_id, course_id, user_id, full_name, phone, message, details, whatsapp_verified)
  values (p_academy, p_course, auth.uid(), v_name, v_phone, v_msg, v_details, v_verified) returning id into v_id;
  return v_id;
end $$;

revoke execute on function public.start_phone_verification(text, text), public.check_phone_verification(text, text),
  public.submit_admission(uuid, uuid, text, text, text, jsonb), public.clean_admission_details(jsonb) from public, anon;
grant execute on function public.start_phone_verification(text, text), public.check_phone_verification(text, text),
  public.submit_admission(uuid, uuid, text, text, text, jsonb) to authenticated;


-- ===== 20261116000027_academy_slug_check.sql =====
-- Migration 27: tell someone, before they create an account, whether the web address they want is already taken.
-- Before: the academy sign-up form could only find out after the account existed (register_academy raised a duplicate error),
-- so a person could confirm their email and then be told the address was gone.
-- Now: one read-only function that answers yes or no. It reveals only whether an address is in use, which is already visible to
-- anyone who tries the link, and nothing else about the academy. Adds one function; no table, policy or data changes.
-- Safe to run once, after migration 26.

create or replace function public.academy_slug_taken(p_slug text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.academies where slug = lower(trim(coalesce(p_slug, ''))));
$$;

revoke all on function public.academy_slug_taken(text) from public;
grant execute on function public.academy_slug_taken(text) to anon, authenticated;


-- ===== 20261117000028_academy_profile.sql =====
-- Migration 28: the academy registration answers.
-- The sign-up form now asks what kind of academy this is, what it teaches, to whom, how, in which languages, and a little about the
-- person registering. These are stored on the academy so the platform team can review an application properly and the storefront can
-- show real facts instead of a bare name. Everything is optional at the database level (older academies have none of it); the
-- sign-up form decides which answers are required. Values are short fixed codes, checked here as well as in the app.
--
-- No policy changes: the academies row is already readable by its owner, its staff and the platform team, and writable by its staff
-- (academies_guard still stops anyone but a platform administrator changing status, owner or web address).
-- Public pages read only the columns they show. terms_accepted_at, owner_role and referral_source are not secret (anyone can read an
-- active academy row), they are simply never shown. The owner's private WhatsApp number is stored elsewhere: see set_owner_phone below.

alter table public.academies
  add column academy_type text check (academy_type is null or academy_type in ('madrasa', 'institute', 'individual', 'online', 'mosque', 'other')),
  add column subjects text[] check (subjects is null or (
    cardinality(subjects) between 1 and 9
    and subjects <@ array['quran', 'hifz', 'arabic', 'hadith', 'fiqh', 'darse_nizami', 'aqeedah_seerah', 'kids', 'other']::text[])),
  add column board text check (board is null or board in ('wifaq', 'tanzeem', 'rabita', 'independent', 'other')),
  add column audience text[] check (audience is null or (
    cardinality(audience) between 1 and 3 and audience <@ array['brothers', 'sisters', 'children']::text[])),
  add column teaching_modes text[] check (teaching_modes is null or (
    cardinality(teaching_modes) between 1 and 3 and teaching_modes <@ array['live_online', 'recorded', 'in_person']::text[])),
  add column languages text[] check (languages is null or (
    cardinality(languages) between 1 and 6 and languages <@ array['ur', 'en', 'ar', 'ps', 'sd', 'pa']::text[])),
  add column established_year int check (established_year is null or established_year between 1900 and 2100),
  add column student_range text check (student_range is null or student_range in ('1-25', '26-100', '101-500', '500+')),
  add column teacher_range text check (teacher_range is null or teacher_range in ('1', '2-5', '6-20', '20+')),
  add column owner_role text check (owner_role is null or owner_role in ('owner', 'principal', 'teacher', 'admin')),
  add column referral_source text check (referral_source is null or referral_source in ('search', 'social', 'friend', 'event', 'other')),
  add column terms_accepted_at timestamptz;

-- The one-line description from the sign-up form goes in the existing `description` column (the form limits it to 300 characters;
-- the dashboard's own limit of 2000 is unchanged, so no constraint is added here and no existing row can be affected).

-- The owner's private WhatsApp number. The academies row is readable by anyone once the academy is active (academies_select is
-- row-level, so every column is visible), so a number the owner chose NOT to publish must not be stored there. It goes on the
-- owner's own membership row instead: memberships are readable only by their owner, the academy's staff and the platform team.
-- Staff cannot change an owner row (memberships_update), so the owner saves it through this function. The number the owner CHOSE
-- to publish is still copied to academies.contact_whatsapp by the app.
create function public.set_owner_phone(p_academy uuid, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_phone text := nullif(trim(coalesce(p_phone, '')), '');
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9 ()-]{7,20}$' then
    raise exception 'Enter a valid phone number' using errcode = '22023';
  end if;
  update public.memberships set phone = v_phone
   where academy_id = p_academy and user_id = auth.uid() and role = 'academy_owner';
  if not found then raise exception 'Only the owner of this academy can do that' using errcode = '42501'; end if;
end $$;
revoke all on function public.set_owner_phone(uuid, text) from public, anon;
grant execute on function public.set_owner_phone(uuid, text) to authenticated;


-- ===== 20261117000029_student_background.sql =====
-- Migration 29: the optional "Your background" answers on a student's profile.
-- Before: the student sign-up form asked for name, gender, country and study stage only.
-- Now: eleven optional answers (schooling, religious education, goals, how and when they like to learn, age band, city, how they heard
-- of us) on public.profiles. They are filled at sign-up by the existing trigger from the account metadata, and the student can change
-- them on My account.
--   * education_level     'none' | 'below_matric' | 'matric' | 'intermediate' | 'diploma' | 'bachelors' | 'postgraduate'
--   * occupation          'school_student' | 'university_student' | 'madrasa_student' | 'employed' | 'self_employed' | 'homemaker' | 'other'
--   * islamic_education   the highest reached: 'none' | 'nazra' | 'tajweed_arabic' | 'hifz' | 'darse_partial' | 'darse_complete' | 'higher' | 'other'
--   * study_goal          'understand_faith' | 'complete_darse' | 'board_exam' | 'become_teacher' | 'revise'
--   * interests           subjects they want to study (the same codes academies use for what they teach)
--   * study_modes         'live_online' | 'recorded' | 'in_person'
--   * study_languages     'ur' | 'en' | 'ar' | 'ps' | 'sd' | 'pa'
--   * availability        'morning' | 'afternoon' | 'evening' | 'night' | 'weekends'
--   * age_group           a band, never a date of birth: 'under_18' | '18_24' | '25_34' | '35_49' | '50_plus'
--   * city                free text, 2 to 80 characters
--   * referral_source     'search' | 'social' | 'friend' | 'event' | 'other'
-- Who can read them: no policy changes. profiles_select already limits a profile to its owner and platform administrators, so an
-- academy's student list never shows these. profiles_update_own already lets a student edit their own row.
-- The trigger turns any unexpected value into NULL instead of raising, and a failure in the new part is swallowed, so a malformed
-- sign-up request can never be rejected by this table. Adds columns and replaces one function in place; no DROP, no data deleted.
-- Safe to run once, after migration 28.

alter table public.profiles
  add column if not exists education_level text check (education_level is null or education_level in ('none', 'below_matric', 'matric', 'intermediate', 'diploma', 'bachelors', 'postgraduate')),
  add column if not exists occupation text check (occupation is null or occupation in ('school_student', 'university_student', 'madrasa_student', 'employed', 'self_employed', 'homemaker', 'other')),
  add column if not exists islamic_education text check (islamic_education is null or islamic_education in ('none', 'nazra', 'tajweed_arabic', 'hifz', 'darse_partial', 'darse_complete', 'higher', 'other')),
  add column if not exists study_goal text check (study_goal is null or study_goal in ('understand_faith', 'complete_darse', 'board_exam', 'become_teacher', 'revise')),
  add column if not exists interests text[] check (interests is null or (
    cardinality(interests) between 1 and 9
    and interests <@ array['quran', 'hifz', 'arabic', 'hadith', 'fiqh', 'darse_nizami', 'aqeedah_seerah', 'kids', 'other']::text[])),
  add column if not exists study_modes text[] check (study_modes is null or (
    cardinality(study_modes) between 1 and 3 and study_modes <@ array['live_online', 'recorded', 'in_person']::text[])),
  add column if not exists study_languages text[] check (study_languages is null or (
    cardinality(study_languages) between 1 and 6 and study_languages <@ array['ur', 'en', 'ar', 'ps', 'sd', 'pa']::text[])),
  add column if not exists availability text[] check (availability is null or (
    cardinality(availability) between 1 and 5 and availability <@ array['morning', 'afternoon', 'evening', 'night', 'weekends']::text[])),
  add column if not exists age_group text check (age_group is null or age_group in ('under_18', '18_24', '25_34', '35_49', '50_plus')),
  add column if not exists city text check (city is null or char_length(city) between 2 and 80),
  add column if not exists referral_source text check (referral_source is null or referral_source in ('search', 'social', 'friend', 'event', 'other'));

-- The codes of a JSON list that are on the allowed list, without repeats and in the order given; NULL if there are none (a column may
-- not hold an empty list). Anything that is not a list gives NULL.
create or replace function public.pick_codes(p_value jsonb, p_allowed text[]) returns text[]
language plpgsql immutable set search_path = '' as $$
declare picked text[];
begin
  if p_value is null or jsonb_typeof(p_value) <> 'array' then return null; end if;
  select array_agg(d.code order by d.pos) into picked
  from (
    select e.code, min(e.pos) as pos
    from jsonb_array_elements_text(p_value) with ordinality as e(code, pos)
    where e.code = any (p_allowed)
    group by e.code
  ) d;
  return picked;
end $$;

-- Copies the answers from a metadata object onto the student's profile. Called by the sign-up trigger below and by the backfill; not
-- for anyone else, so nobody can run it from the API.
create or replace function public.apply_student_details(p_user uuid, m jsonb) returns void
language sql set search_path = '' as $$
  update public.profiles set
    education_level   = case when m ->> 'education_level' in ('none', 'below_matric', 'matric', 'intermediate', 'diploma', 'bachelors', 'postgraduate') then m ->> 'education_level' end,
    occupation        = case when m ->> 'occupation' in ('school_student', 'university_student', 'madrasa_student', 'employed', 'self_employed', 'homemaker', 'other') then m ->> 'occupation' end,
    islamic_education = case when m ->> 'islamic_education' in ('none', 'nazra', 'tajweed_arabic', 'hifz', 'darse_partial', 'darse_complete', 'higher', 'other') then m ->> 'islamic_education' end,
    study_goal        = case when m ->> 'study_goal' in ('understand_faith', 'complete_darse', 'board_exam', 'become_teacher', 'revise') then m ->> 'study_goal' end,
    interests         = public.pick_codes(m -> 'interests', array['quran', 'hifz', 'arabic', 'hadith', 'fiqh', 'darse_nizami', 'aqeedah_seerah', 'kids', 'other']),
    study_modes       = public.pick_codes(m -> 'study_modes', array['live_online', 'recorded', 'in_person']),
    study_languages   = public.pick_codes(m -> 'study_languages', array['ur', 'en', 'ar', 'ps', 'sd', 'pa']),
    availability      = public.pick_codes(m -> 'availability', array['morning', 'afternoon', 'evening', 'night', 'weekends']),
    age_group         = case when m ->> 'age_group' in ('under_18', '18_24', '25_34', '35_49', '50_plus') then m ->> 'age_group' end,
    city              = case when char_length(btrim(m ->> 'city')) between 2 and 80 then btrim(m ->> 'city') end,
    referral_source   = case when m ->> 'referral_source' in ('search', 'social', 'friend', 'event', 'other') then m ->> 'referral_source' end
  where id = p_user;
$$;
revoke all on function public.apply_student_details(uuid, jsonb) from public, anon, authenticated;

-- Migration 24's trigger, unchanged, plus the new answers. The new part runs in its own block: if anything in it went wrong, the
-- account and its profile are still created.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, full_name, gender, country, study_level)
  values (
    new.id,
    m ->> 'full_name',
    case when m ->> 'gender' in ('male', 'female') then m ->> 'gender' end,
    case when m ->> 'country' ~ '^[A-Z]{2}$' then m ->> 'country' end,
    case when m ->> 'study_level' in ('new', 'I', 'II', 'III', 'IV', 'unsure') then m ->> 'study_level' end
  ) on conflict do nothing;
  begin
    perform public.apply_student_details(new.id, m);
  exception when others then
    null;
  end;
  return new;
end $$;

-- Backfill: accounts that signed up after the app was updated but before this migration ran hold their answers only in the account
-- metadata. Copy them over for profiles that have none yet (never overwrites an answer already saved).
select public.apply_student_details(p.id, u.raw_user_meta_data)
from public.profiles p
join auth.users u on u.id = p.id
where p.education_level is null and p.occupation is null and p.islamic_education is null and p.study_goal is null
  and p.interests is null and p.study_modes is null and p.study_languages is null and p.availability is null
  and p.age_group is null and p.city is null and p.referral_source is null
  and u.raw_user_meta_data is not null
  and (u.raw_user_meta_data ->> 'education_level' is not null or u.raw_user_meta_data ->> 'occupation' is not null
    or u.raw_user_meta_data ->> 'islamic_education' is not null or u.raw_user_meta_data ->> 'study_goal' is not null
    or u.raw_user_meta_data -> 'interests' is not null or u.raw_user_meta_data -> 'study_modes' is not null
    or u.raw_user_meta_data -> 'study_languages' is not null or u.raw_user_meta_data -> 'availability' is not null
    or u.raw_user_meta_data ->> 'age_group' is not null or u.raw_user_meta_data ->> 'city' is not null
    or u.raw_user_meta_data ->> 'referral_source' is not null);

