-- Migration 62 for the Ilm Academy Platform: a time zone for each person's notices and emails. Run once in the Supabase SQL editor.
-- Run it only after migrations 1 to 61 are applied. It adds one nullable column (notification_prefs.time_zone) and one function
-- (set_notification_time_zone) that the new "Your time zone" card on the Notifications page calls. Class reminder emails are then
-- written in the person's own zone. No existing row is touched until someone saves a zone.
-- Safe to run twice.

-- ===== 20261231000062_notification_time_zone.sql =====
-- Migration 62: a time zone for each person's notices and emails.
-- Class reminders and cancellation emails were written in Pakistan time for everybody. Now each person can choose their own zone
-- (Notifications page -> "Your time zone"), and reminders are written in it. Nothing is required: a person who has not chosen one
-- gets the default the site uses. Additive only: one nullable column and one function.

alter table public.notification_prefs add column if not exists time_zone text;

alter table public.notification_prefs drop constraint if exists notification_prefs_time_zone_check;
alter table public.notification_prefs add constraint notification_prefs_time_zone_check
  check (time_zone is null or (char_length(time_zone) between 1 and 64 and time_zone ~ '^[A-Za-z0-9_+/-]+$'));

-- Saves the signed-in person's own time zone. An empty value clears it. Only a real zone name is accepted.
create or replace function public.set_notification_time_zone(p_zone text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_zone text := nullif(btrim(coalesce(p_zone, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if v_zone is not null and not exists (select 1 from pg_catalog.pg_timezone_names n where n.name = v_zone) then
    raise exception 'That time zone is not recognised' using errcode = '22023';
  end if;
  insert into public.notification_prefs (user_id, time_zone) values (auth.uid(), v_zone)
  on conflict (user_id) do update set time_zone = excluded.time_zone;
end $$;
revoke execute on function public.set_notification_time_zone(text) from public, anon;
grant execute on function public.set_notification_time_zone(text) to authenticated;
