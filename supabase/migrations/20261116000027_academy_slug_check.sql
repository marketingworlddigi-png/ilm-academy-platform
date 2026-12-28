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
