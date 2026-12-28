-- Migration 52: courses the owner adds in the dashboard can appear on the public website.
--
-- The website's 18 built-in courses live in code (src/content/academy/courses.ts). A course the owner adds later lives only in the
-- database, so the website needs two things: where to keep the website-only details (age range, class length, who it suits, FAQ, which
-- photograph) and a safe way for the public pages to read the published ones.
--
-- 1. courses.site_page: one optional JSON object per course. The dashboard validates it before saving; the check here only keeps it an
--    object and a sane size, so a bad write can never make the public page too large to render.
-- 2. site_courses(): what the public website may read. Only PUBLISHED, not-deleted courses of the OWNER's own academy (the one
--    marked is_house) when that academy is ACTIVE. Drafts, archived courses and other academies' courses are never
--    returned. It also returns the lesson titles (the "what you will work on" list) so the page is never empty.
--
-- Nothing here changes who can read or write anything that was readable or writable before.

alter table public.courses
  add column if not exists site_page jsonb
  check (site_page is null or (jsonb_typeof(site_page) = 'object' and char_length(site_page::text) <= 12000));

comment on column public.courses.site_page is 'Optional website-only details for this course: group, ar, photo, line, ages, classLength, level, suits, work, lesson, time, faq. Validated by the dashboard; read by site_courses().';

create or replace function public.site_courses()
returns table (slug text, title text, summary text, description text, site_page jsonb, work text[], published_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.slug, c.title, c.summary, c.description, c.site_page,
         coalesce((
           select array_agg(l.title order by m.position, m.created_at, l.position, l.created_at)
           from public.lessons l
           join public.course_modules m on m.id = l.module_id
           where l.course_id = c.id
         ), '{}'::text[]),
         c.published_at
  from public.courses c
  join public.academies a on a.id = c.academy_id
  where a.is_house
    and a.status = 'active'
    and a.deleted_at is null
    and c.status = 'published'
    and c.deleted_at is null
  order by c.published_at nulls last, c.created_at
  limit 200;
$$;

revoke all on function public.site_courses() from public;
grant execute on function public.site_courses() to anon, authenticated;
