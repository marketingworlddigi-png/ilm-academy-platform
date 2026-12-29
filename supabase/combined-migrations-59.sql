-- Migration 59 for the Ilm Academy Platform: the public website can ask whether referrals are on. Run once in the Supabase SQL editor.
-- Run it only after migrations 1 to 58 are applied. It adds one small function and changes nothing else: no table, no row and no
-- existing permission changes. The public "Refer a family" page and the code box on the free trial form use it so they show only while
-- the owner has switched the program on in Fees, Referrals. It returns only on or off and the percentage (never the percentage while
-- off), and only for the owner's own academy.
-- Safe to run twice.

-- ===== 20261229000059_site_referral_program.sql =====
-- Migration 59: the public website can ask whether the owner's referral program is on.
--
-- The public "Refer a family" page, its footer link and the code box on the free trial form must show only while the owner has
-- switched the program on (Fees, Referrals). Those pages are read by visitors who are not signed in, and the referral tables are locked
-- (migration 58), so this adds ONE small function the website may call:
--
--   site_referral_program()  ->  {"enabled": true, "percent": 20}   when the owner's own academy has the program on
--                                {"enabled": false}                 in every other case (off, no settings yet, academy not active)
--
-- It reads only the OWNER's academy (the one marked is_house), only while that academy is active, and returns nothing but the on/off
-- state and the percentage. The percentage is never returned while the program is off. No code, no name, no count of any family is
-- exposed, and no table becomes readable.
-- Safe to run twice: the function is replaced and nothing is deleted.

create or replace function public.site_referral_program()
returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (
      select case
               when s.enabled then jsonb_build_object('enabled', true, 'percent', s.reward_percent)
               else jsonb_build_object('enabled', false)
             end
      from public.academies a
      left join public.referral_settings s on s.academy_id = a.id
      where a.is_house
        and a.status = 'active'
        and a.deleted_at is null
      limit 1
    ),
    jsonb_build_object('enabled', false)
  );
$$;

revoke all on function public.site_referral_program() from public;
grant execute on function public.site_referral_program() to anon, authenticated;
