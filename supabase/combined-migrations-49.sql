-- Migration 49 for the Ilm Academy Platform: your own academy (Al Hikma Quran Academy) is no longer counted as a customer, and the admin can add partner academies. Run once in the Supabase SQL editor (project: education-platform).
-- Run it only after migrations 1 to 48 are applied. Nothing is deleted. It marks the academy 'al-hikma-quran-academy' as your own, rewrites two admin views so they count partner academies only, and adds two admin functions.
-- The editor runs the whole paste as one request, so a failure should leave nothing half-applied. Until it is run, the app keeps working: it finds your academy from the HOUSE_ACADEMY_SLUG setting and hides the Add academy button.

-- ===== 20261220000049_house_academy.sql =====
-- Migration 49: the platform owner's own academy is not a customer.
-- The site now runs one academy that the platform owner runs themself ("Al Hikma Quran Academy"). The platform admin pages were counting it
-- as a paying customer (its subscription is "active" on the biggest plan, so it added that plan's price to the monthly revenue). This
-- migration marks that academy as the house academy and keeps it out of the partner-business numbers.
--
-- Part 1  academies.is_house: at most one academy can carry it, and only a platform administrator (or the database owner, in the SQL editor)
--         can set or clear it.
-- Part 2  Guards: the house academy cannot be suspended, moved to another plan, extended or invoiced through the app. It has no plan,
--         trial or billing. The SQL editor is exempt (auth.uid() is null there), so the owner can still repair it by hand.
-- Part 3  platform_overview() and platform_academies() leave the house academy out of the counts and money; platform_academies() says
--         which row is the house academy. platform_house() gives the "your academy" panel its own numbers.
-- Part 4  admin_create_academy(): a platform administrator adds a partner academy for an owner who already has an account. It starts
--         active on the default plan with the normal trial, exactly as an approved application would.
-- Part 5  Marks the existing academy 'al-hikma-quran-academy' as the house academy (a no-op where it does not exist).
--
-- Nothing is deleted. Run it once in the Supabase SQL editor, after migrations 1 to 48.

-- ------------------------------------------------------------------ 1. the flag
alter table public.academies add column if not exists is_house boolean not null default false;
create unique index if not exists academies_one_house_idx on public.academies (is_house) where is_house and deleted_at is null;

-- The guard from migration 25, with one more thing only a platform administrator may change.
create or replace function public.academies_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_wl boolean;
begin
  if auth.uid() is not null and not public.is_super_admin() then
    -- resubmit_academy() sets a transaction-local flag (migration 11); it is not reachable from a client request.
    if current_setting('app.academy_resubmit', true) = 'on' and old.status in ('needs_info', 'rejected') and new.status = 'pending'
       and new.owner_id is not distinct from old.owner_id and new.status_note is not distinct from old.status_note and new.slug is not distinct from old.slug
       and new.is_house is not distinct from old.is_house then
      return new;
    end if;
    if new.status is distinct from old.status or new.owner_id is distinct from old.owner_id
       or new.status_note is distinct from old.status_note or new.slug is distinct from old.slug or new.is_house is distinct from old.is_house then
      raise exception 'Only a platform administrator can change academy status, owner or web address' using errcode = '42501';
    end if;
    if new.hide_platform_brand and not old.hide_platform_brand then
      select p.white_label into v_wl from public.academy_subscriptions s join public.academy_plans p on p.id = s.plan_id where s.academy_id = new.id;
      if not coalesce(v_wl, true) then raise exception 'White-labelling is not part of your plan. Upgrade to remove the platform branding.' using errcode = '42501'; end if;
    end if;
  end if;
  return new;
end $$;

-- ------------------------------------------------------------------ 2. the house academy is never suspended, re-planned or billed
create or replace function public.review_academy(p_academy uuid, p_status public.academy_status, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.academies%rowtype; v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not public.is_super_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into a from public.academies where id = p_academy and deleted_at is null for update;
  if not found then raise exception 'Academy not found' using errcode = 'P0002'; end if;
  if a.is_house and p_status <> 'active' then
    raise exception 'This is your own academy. It cannot be suspended or rejected.' using errcode = '22023';
  end if;
  if p_status = 'pending' then raise exception 'An academy cannot be moved back to pending' using errcode = '22023'; end if;
  if p_status <> 'active' and (v_note is null or char_length(v_note) < 3) then
    raise exception 'Give a short note so the academy knows why' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) > 500 then raise exception 'Keep the note under 500 characters' using errcode = '22023'; end if;
  if a.status = p_status and a.status_note is not distinct from v_note then return; end if;
  update public.academies set status = p_status, status_note = v_note where id = p_academy;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'academy.reviewed', 'academy', p_academy::text,
          jsonb_build_object('from', a.status, 'to', p_status, 'note', v_note, 'slug', a.slug));
end $$;

create or replace function public.house_academy_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and exists (select 1 from public.academies a where a.id = new.academy_id and a.is_house) then
    raise exception 'This is your own academy. It has no plan, trial or billing.' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists academy_subscriptions_house_guard on public.academy_subscriptions;
create trigger academy_subscriptions_house_guard before update on public.academy_subscriptions
  for each row execute function public.house_academy_guard();
drop trigger if exists academy_invoices_house_guard on public.academy_invoices;
create trigger academy_invoices_house_guard before insert on public.academy_invoices
  for each row execute function public.house_academy_guard();

-- ------------------------------------------------------------------ 3. the platform's numbers: partner academies only
create or replace function public.platform_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not public.is_super_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select jsonb_build_object(
    'academies', jsonb_build_object(
      'total', (select count(*) from public.academies where deleted_at is null and not is_house),
      'active', (select count(*) from public.academies where deleted_at is null and not is_house and status = 'active'),
      'pending', (select count(*) from public.academies where deleted_at is null and not is_house and status in ('pending', 'needs_info')),
      'new_30d', (select count(*) from public.academies where deleted_at is null and not is_house and created_at > now() - interval '30 days')),
    'billing', jsonb_build_object(
      'trial', (select count(*) from public.academies a where a.deleted_at is null and not a.is_house and a.status = 'active' and public.academy_billing_state(a.id) = 'trial'),
      'paying', (select count(*) from public.academy_subscriptions s join public.academies a on a.id = s.academy_id
                 where a.deleted_at is null and not a.is_house and a.status = 'active' and s.status = 'active' and public.academy_billing_state(a.id) in ('active', 'grace')),
      'lapsed', (select count(*) from public.academies a where a.deleted_at is null and not a.is_house and a.status = 'active' and public.academy_billing_state(a.id) = 'lapsed'),
      'mrr_paisa', (select coalesce(sum(p.price_paisa), 0) from public.academy_subscriptions s join public.academy_plans p on p.id = s.plan_id
                    join public.academies a on a.id = s.academy_id
                    where a.deleted_at is null and not a.is_house and a.status = 'active' and s.status = 'active' and public.academy_billing_state(a.id) in ('active', 'grace')),
      'collected_30d_paisa', (select coalesce(sum(i.amount_paisa), 0) from public.academy_invoices i join public.academies a on a.id = i.academy_id
                              where not a.is_house and i.status = 'paid' and i.paid_at > now() - interval '30 days'),
      'awaiting_review', (select count(*) from public.academy_invoices i join public.academies a on a.id = i.academy_id where not a.is_house and i.status = 'submitted'),
      'unpaid_paisa', (select coalesce(sum(i.amount_paisa), 0) from public.academy_invoices i join public.academies a on a.id = i.academy_id
                       where not a.is_house and i.status in ('open', 'submitted'))),
    'learning', jsonb_build_object(
      'students', (select count(distinct m.user_id) from public.memberships m join public.academies a on a.id = m.academy_id
                   where m.role = 'student' and m.status = 'active' and a.deleted_at is null and not a.is_house),
      'enrollments', (select count(*) from public.enrollments e join public.courses c on c.id = e.course_id join public.academies a on a.id = c.academy_id
                      where e.status = 'active' and not a.is_house),
      'courses_published', (select count(*) from public.courses c join public.academies a on a.id = c.academy_id
                            where c.deleted_at is null and c.status = 'published' and not a.is_house),
      'admissions_new', (select count(*) from public.admissions d join public.academies a on a.id = d.academy_id where d.status = 'new' and not a.is_house),
      'certificates', (select count(*) from public.certificates x join public.academies a on a.id = x.academy_id where x.revoked_at is null and not a.is_house)),
    'series', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'n', coalesce(x.n, 0)) order by d.day), '[]'::jsonb)
               from (select (current_date - g)::date as day from generate_series(0, 13) g) d
               left join (select e.enrolled_at::date as day, count(*) n
                          from public.enrollments e join public.courses c on c.id = e.course_id join public.academies a on a.id = c.academy_id
                          where e.enrolled_at > current_date - 14 and not a.is_house group by 1) x on x.day = d.day))
  into r;
  return r;
end $$;

-- One more column (is_house), so the old function has to go first.
drop function if exists public.platform_academies();
create function public.platform_academies()
returns table (id uuid, slug text, name text, status public.academy_status, created_at timestamptz, owner_name text, owner_email text,
               city text, country text, plan_code text, plan_name text, plan_price_paisa integer, billing_state text,
               trial_ends_at timestamptz, paid_through timestamptz, students integer, teachers integer, courses_published integer,
               courses_total integer, enrollments integer, admissions_new integer, last_active timestamptz, is_house boolean)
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
      a.updated_at),
    a.is_house
  from public.academies a
  left join public.academy_subscriptions s on s.academy_id = a.id
  left join public.academy_plans p on p.id = s.plan_id
  left join public.profiles op on op.id = a.owner_id
  left join auth.users ou on ou.id = a.owner_id
  where a.deleted_at is null
  order by a.is_house desc, a.created_at desc;
end $$;

-- The "your academy" panel on the admin overview: the house academy's own numbers, or null if none is marked.
create function public.platform_house() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.academies%rowtype;
begin
  if not public.is_super_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into a from public.academies where is_house and deleted_at is null;
  if not found then return null; end if;
  return jsonb_build_object(
    'id', a.id, 'slug', a.slug, 'name', a.name, 'status', a.status,
    'students', (select count(*) from public.memberships where academy_id = a.id and role = 'student' and status = 'active'),
    'teachers', (select count(*) from public.memberships where academy_id = a.id and role = 'instructor' and status = 'active'),
    'courses_published', (select count(*) from public.courses where academy_id = a.id and deleted_at is null and status = 'published'),
    'enrollments', (select count(*) from public.enrollments e join public.courses c on c.id = e.course_id where c.academy_id = a.id and e.status = 'active'),
    'requests_new', (select count(*) from public.enquiries where academy_id = a.id and status = 'new')
                    + (select count(*) from public.admissions where academy_id = a.id and status = 'new'));
end $$;

revoke execute on function public.platform_overview(), public.platform_academies(), public.platform_house() from public, anon;
grant execute on function public.platform_overview(), public.platform_academies(), public.platform_house() to authenticated;

-- ------------------------------------------------------------------ 4. add a partner academy
-- The owner must already have an account (they sign up first). The academy starts ACTIVE on the default plan with the normal trial: it is
-- created pending, then approved, which is what starts the trial clock (see academies_subscription()).
create function public.admin_create_academy(p_name text, p_slug text, p_owner_email text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := trim(coalesce(p_name, '')); v_slug text := lower(trim(coalesce(p_slug, ''))); v_email text := lower(trim(coalesce(p_owner_email, '')));
  v_owner uuid; v_id uuid;
begin
  if not public.is_super_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if char_length(v_name) not between 2 and 120 then raise exception 'Enter an academy name of 2 to 120 characters' using errcode = '22023'; end if;
  if v_slug !~ '^[a-z0-9]([a-z0-9-]{1,38})[a-z0-9]$' then
    raise exception 'The web address needs 3 to 40 lowercase letters, numbers or hyphens' using errcode = '22023';
  end if;
  if v_slug in ('admin', 'api', 'auth', 'academy', 'academies', 'account', 'library', 'books', 'pricing', 'checkout', 'login', 'signup',
                'ilm', 'ilm-academy', 'support', 'help', 'www') then
    raise exception 'That web address is reserved' using errcode = '22023';
  end if;
  if exists (select 1 from public.academies where slug = v_slug) then
    raise exception 'That web address is already used by another academy' using errcode = '23505';
  end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Enter the email address the owner signed up with' using errcode = '22023';
  end if;
  select u.id into v_owner from auth.users u where lower(u.email) = v_email limit 1;
  if v_owner is null then
    raise exception 'There is no account with that email yet. Ask the owner to sign up first, then add the academy.' using errcode = 'P0002';
  end if;
  insert into public.academies (name, slug, owner_id, status) values (v_name, v_slug, v_owner, 'pending') returning id into v_id;
  insert into public.memberships (academy_id, user_id, role, status) values (v_id, v_owner, 'academy_owner', 'active');
  update public.academies set status = 'active' where id = v_id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), v_id, 'academy.created_by_admin', 'academy', v_id::text, jsonb_build_object('name', v_name, 'slug', v_slug, 'owner', v_owner));
  return v_id;
end $$;
revoke execute on function public.admin_create_academy(text, text, text) from public, anon;
grant execute on function public.admin_create_academy(text, text, text) to authenticated;

-- ------------------------------------------------------------------ 5. mark the existing academy
-- The SQL editor has no signed-in user, so the guard above lets this through. Where the academy does not exist this changes nothing.
update public.academies set is_house = true where slug = 'al-hikma-quran-academy' and deleted_at is null and not is_house;
