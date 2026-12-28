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
