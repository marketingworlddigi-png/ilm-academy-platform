-- Migration 53 for the Ilm Academy Platform: Bulgaria bills in euros, Hungary in forints and Romania in lei. Run once in the Supabase SQL editor.
-- Run it only after migrations 1 to 52 are applied. Nothing is deleted and no saved invoice, rate or price changes. It replaces two small
-- functions: the list of currencies an academy can bill in, and which currency each country uses.
-- Until it is run, the app keeps working as before: a student in one of those three countries is simply billed in US dollars.

-- ===== 20261223000053_more_fee_currencies.sql =====
-- Migration 53: three more countries bill in their own currency.
--
-- Bulgaria began using the euro on 1 January 2026, so it joins the euro countries. Hungary (forint) and Romania (leu) are EU countries
-- that keep their own currency; until now a student there was billed in US dollars because the country was not in the list.
-- This changes only two functions (the list of currencies, and which currency a country uses). It adds no table and no column, and it
-- does not touch any invoice, rate or price already saved. A student whose country was not listed is billed in the new currency from
-- their next charge; an invoice that already exists keeps the currency it was made in.
--
-- The same lists live in src/modules/academy-platform/currency.ts; tests/unit/currency.test.ts compares the two so they cannot drift.

-- The currencies an academy can bill in. HUF and RON go at the end so the order of the others on the rates screen does not change.
create or replace function public.fee_currencies() returns text[] language sql immutable set search_path = '' as $$
  select array['USD', 'GBP', 'CAD', 'EUR', 'AUD', 'NZD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'AED', 'SAR', 'QAR', 'PKR', 'INR', 'BDT', 'MYR', 'SGD', 'ZAR', 'TRY', 'EGP', 'NGN', 'HUF', 'RON'];
$$;

-- The currency of a student's country. A missing or unlisted country is billed in US dollars.
create or replace function public.currency_for_country(p_country text) returns text language sql immutable set search_path = '' as $$
  select case upper(coalesce(p_country, ''))
    when 'US' then 'USD'
    when 'GB' then 'GBP'
    when 'CA' then 'CAD'
    when 'AU' then 'AUD'
    when 'NZ' then 'NZD'
    when 'CH' then 'CHF'
    when 'SE' then 'SEK'
    when 'NO' then 'NOK'
    when 'DK' then 'DKK'
    when 'PL' then 'PLN'
    when 'CZ' then 'CZK'
    when 'HU' then 'HUF'
    when 'RO' then 'RON'
    when 'AT' then 'EUR'
    when 'BE' then 'EUR'
    when 'BG' then 'EUR'
    when 'CY' then 'EUR'
    when 'DE' then 'EUR'
    when 'EE' then 'EUR'
    when 'ES' then 'EUR'
    when 'FI' then 'EUR'
    when 'FR' then 'EUR'
    when 'GR' then 'EUR'
    when 'HR' then 'EUR'
    when 'IE' then 'EUR'
    when 'IT' then 'EUR'
    when 'LT' then 'EUR'
    when 'LU' then 'EUR'
    when 'LV' then 'EUR'
    when 'MT' then 'EUR'
    when 'NL' then 'EUR'
    when 'PT' then 'EUR'
    when 'SI' then 'EUR'
    when 'SK' then 'EUR'
    when 'AE' then 'AED'
    when 'SA' then 'SAR'
    when 'QA' then 'QAR'
    when 'PK' then 'PKR'
    when 'IN' then 'INR'
    when 'BD' then 'BDT'
    when 'MY' then 'MYR'
    when 'SG' then 'SGD'
    when 'ZA' then 'ZAR'
    when 'TR' then 'TRY'
    when 'EG' then 'EGP'
    when 'NG' then 'NGN'
    else 'USD' end;
$$;

-- Replacing a function keeps who may run it; this states it again so the file reads on its own.
revoke all on function public.fee_currencies(), public.currency_for_country(text) from public, anon;
grant execute on function public.fee_currencies(), public.currency_for_country(text) to authenticated;
