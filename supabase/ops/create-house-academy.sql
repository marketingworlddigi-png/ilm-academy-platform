-- Create the real academy (Al Hikma Quran Academy) and make you its owner and a platform administrator.
-- Paste ONE PART at a time into the Supabase SQL Editor (project: education-platform) and press Run.
-- Highlight a part first if you like: the editor then runs only what is highlighted.
--
-- This script needs migration 49 (the "your own academy" marker, supabase/combined-migrations-49.sql) to be applied first.
-- If you already ran this script before migration 49 existed, you do not need to run it again: migration 49 marks the academy itself.
--
-- Before you start: you must already have an account. Either sign up on the site (/signup) or add yourself in
-- Supabase > Authentication > Users > Add user (tick "Auto Confirm User"). The account is made by you, not by this script.
--
-- What this script does:
--   * PART 0 only looks. It shows the accounts that exist, which of them is already a platform administrator, and which academies exist.
--   * PART 1 does everything in one go: makes the account with YOUR email a platform administrator (if it is not one already), creates the
--     academy as ACTIVE, makes you its owner, and puts it on the biggest plan as "active, not billed" so it never goes into a trial that runs out.
--     (If it stayed on the default 14-day trial, free-trial requests from the site would stop being accepted after the trial.)
--   * PART 2 checks the result. It changes nothing.
--   * PART 3 (commented out) hides the academy again if you change your mind.
--
-- It does not touch any other academy, book or course. If the academy already exists, PART 1 stops with a message and changes nothing.
-- After PART 1, put the web address below in your server settings as HOUSE_ACADEMY_SLUG:   al-hikma-quran-academy


-- ===========================================================================================================================
-- PART 0: LOOK. Changes nothing. Shows who can sign in and who is already an administrator.
-- ===========================================================================================================================
select u.id, u.email, (u.email_confirmed_at is not null) as email_confirmed, (pa.user_id is not null) as is_platform_admin
from auth.users u
left join public.platform_admins pa on pa.user_id = u.id
order by u.email
limit 50;

select a.slug, a.name, a.status, a.deleted_at, a.created_at
from public.academies a
order by a.created_at;


-- ===========================================================================================================================
-- PART 1: CREATE. Replace PUT-YOUR-EMAIL-HERE with the email of the account you made (keep the quotes). Then run this whole part once.
-- ===========================================================================================================================
do $$
declare
  v_email text := lower(trim('PUT-YOUR-EMAIL-HERE'));
  v_name text := 'Al Hikma Quran Academy';
  v_slug text := 'al-hikma-quran-academy';
  v_user uuid;
  v_academy uuid;
  v_plan uuid;
begin
  select id into v_user from auth.users where lower(email) = v_email;
  if v_user is null then
    raise exception 'No account found with the email "%". Sign up first, or fix the email, then run this part again.', v_email;
  end if;

  if exists (select 1 from public.academies where slug = v_slug) then
    raise exception 'An academy with the web address "%" already exists (it may be hidden). Nothing was changed. Run PART 0 to look.', v_slug;
  end if;

  -- 1. You become a platform administrator (skipped if you already are).
  insert into public.platform_admins (user_id) values (v_user) on conflict (user_id) do nothing;

  -- 2. The academy, active straight away, with you as the owner.
  insert into public.academies (slug, name, description, status, owner_id, is_house)
  values (v_slug, v_name, 'Live online Quran, Tajweed, Arabic and Islamic studies for families in the USA, UK and Canada.', 'active', v_user, true)
  returning id into v_academy;

  insert into public.memberships (academy_id, user_id, role, status) values (v_academy, v_user, 'academy_owner', 'active');

  -- 3. The biggest plan, marked as paid with no end date: this is your own academy, so it is never billed and never lapses.
  select id into v_plan from public.academy_plans
  order by (max_courses is null) desc, (max_teachers is null) desc, sort_order desc, price_paisa desc
  limit 1;

  insert into public.academy_subscriptions (academy_id, plan_id, status, trial_ends_at, paid_through, note)
  values (v_academy, v_plan, 'active', null, null, 'House academy: owned by the platform, not billed.')
  on conflict (academy_id) do update
    set plan_id = excluded.plan_id, status = 'active', trial_ends_at = null, paid_through = null, note = excluded.note;

  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (null, v_academy, 'academy.house_created', 'academy', v_academy::text, jsonb_build_object('slug', v_slug, 'owner', v_user));
end $$;


-- ===========================================================================================================================
-- PART 2: CHECK. Changes nothing. You should see one row: status active, billing_state active, takes_new_students true,
-- an owner email, and is_platform_admin true for that owner.
-- ===========================================================================================================================
select a.slug, a.name, a.status,
       public.academy_billing_state(a.id) as billing_state,
       public.academy_is_live(a.id) as takes_new_students,
       u.email as owner_email,
       exists (select 1 from public.platform_admins pa where pa.user_id = a.owner_id) as owner_is_platform_admin,
       exists (select 1 from public.memberships m where m.academy_id = a.id and m.user_id = a.owner_id
                 and m.role = 'academy_owner' and m.status = 'active') as owner_has_membership
from public.academies a
join auth.users u on u.id = a.owner_id
where a.slug = 'al-hikma-quran-academy' and a.deleted_at is null;


-- ===========================================================================================================================
-- PART 3 (ONLY IF YOU CHANGE YOUR MIND): hide the academy again. This does not delete anything and does not remove your admin access.
-- Remove the two dashes at the start of each line to run it.
-- ===========================================================================================================================
-- update public.academies set deleted_at = now(), status = 'suspended'
-- where slug = 'al-hikma-quran-academy' and deleted_at is null;
