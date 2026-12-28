-- Migration 37: the installable app. An academy's public page (and the app manifest built from it) needs the short name the academy chose
-- for its home-screen icon. academy_storefront() is the one function that hands out an academy's public face, so the name goes there.
-- Run after migration 35 (which adds academies.app_short_name). Safe to run twice.

create or replace function public.academy_storefront(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.academies%rowtype; v_wl boolean; v_live boolean;
begin
  select * into a from public.academies where slug = lower(coalesce(p_slug, '')) and status = 'active' and deleted_at is null;
  if not found then return null; end if;
  select coalesce(p.white_label, false) into v_wl from public.academy_subscriptions s join public.academy_plans p on p.id = s.plan_id where s.academy_id = a.id;
  v_live := public.academy_is_live(a.id);
  return jsonb_build_object(
    'id', a.id, 'slug', a.slug, 'name', a.name, 'tagline', a.tagline, 'description', a.description, 'welcome_message', a.welcome_message,
    'logo_url', a.logo_url, 'cover_url', a.cover_url, 'brand_color', a.brand_color, 'accent_color', a.accent_color,
    'contact_email', a.contact_email, 'contact_whatsapp', a.contact_whatsapp, 'website_url', a.website_url,
    'facebook_url', a.facebook_url, 'youtube_url', a.youtube_url, 'instagram_url', a.instagram_url, 'city', a.city, 'country', a.country,
    'app_short_name', a.app_short_name,
    'accepting', a.admissions_open and v_live,
    'show_brand', not (a.hide_platform_brand and coalesce(v_wl, true)),
    'courses', (select count(*) from public.courses c where c.academy_id = a.id and c.status = 'published' and c.deleted_at is null),
    'students', (select count(*) from public.memberships m where m.academy_id = a.id and m.role = 'student' and m.status = 'active'),
    'teachers', (select count(*) from public.memberships m where m.academy_id = a.id and m.role = 'instructor' and m.status = 'active'));
end $$;
revoke all on function public.academy_storefront(text) from public;
grant execute on function public.academy_storefront(text) to anon, authenticated;
