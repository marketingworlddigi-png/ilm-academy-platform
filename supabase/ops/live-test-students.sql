-- Four throwaway test students for the live fee test, in the live Supabase project "education-platform".
-- Paste ONE PART AT A TIME into the Supabase SQL editor and press Run. The editor shows only the result of the last statement
-- in a paste, which is why each part is a single statement.
--
-- Why this exists
--   The fee test needs students who have an account and a country (their country picks the currency they are billed in).
--   The public sign-up form cannot make them: Supabase refuses fake example.com addresses, and a real address would be sent
--   a confirmation email. These four accounts are created already confirmed, so no email is sent to anyone.
--
-- What it creates (PART 1)
--   Four rows in auth.users with the emails zz-test-gb@example.com, zz-test-ca@example.com, zz-test-pk@example.com and
--   zz-test-us@example.com, named "ZZ Test Student GB (delete me)" and so on, with country GB, CA, PK, US.
--   The sign-up trigger copies the name and country into public.profiles on its own.
--   Each account gets a random password that nobody is shown, so nobody (not me, not you) can sign in as them. They exist only so the
--   owner can add them to the academy, put them in a batch, charge them a fee and record a payment. Nothing is emailed.
--   Running PART 1 twice is safe: an email that already exists is skipped.
--
-- What it does NOT do
--   It does not add them to the Al Hikma academy. I do that from the owner's dashboard (Students, Add a student), which is the
--   path a real student takes, so that step is tested too.
--
-- Order: PART 1 (create) -> PART 2 (check) -> tell me -> I run the test -> PART 3 (clean up) when we are finished.

-- ===========================================================================================================================
-- PART 1: CREATE the four test accounts.
-- ===========================================================================================================================
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', v.email,
       extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}'::jsonb,
       jsonb_build_object('full_name', v.full_name, 'gender', 'male', 'country', v.cc),
       now(), now(), '', '', '', ''
from (values
  ('zz-test-gb@example.com', 'ZZ Test Student GB (delete me)', 'GB'),
  ('zz-test-ca@example.com', 'ZZ Test Student CA (delete me)', 'CA'),
  ('zz-test-pk@example.com', 'ZZ Test Student PK (delete me)', 'PK'),
  ('zz-test-us@example.com', 'ZZ Test Student US (delete me)', 'US')
) as v(email, full_name, cc)
where not exists (select 1 from auth.users u where lower(u.email) = v.email);

-- ===========================================================================================================================
-- PART 2: CHECK. Changes nothing. Expect four rows, each with the right country and a profile name.
-- ===========================================================================================================================
select u.email, p.full_name, p.country, (u.email_confirmed_at is not null) as confirmed
from auth.users u
left join public.profiles p on p.id = u.id
where u.email like 'zz-test-%@example.com'
order by u.email;

-- ===========================================================================================================================
-- PART 3: CLEAN UP when the test is finished. Removes the four accounts and, because the database deletes whatever hangs off an
-- account together with it, their academy membership, batch seat, fees, payments and receipts too. Only emails that start with
-- "zz-test-" and end with "@example.com" can match, so a real student cannot be touched by accident.
-- ===========================================================================================================================
delete from auth.users where email like 'zz-test-%@example.com';
