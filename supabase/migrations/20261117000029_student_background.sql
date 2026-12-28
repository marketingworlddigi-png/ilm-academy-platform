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
