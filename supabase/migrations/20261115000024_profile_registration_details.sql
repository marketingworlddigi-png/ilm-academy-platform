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
