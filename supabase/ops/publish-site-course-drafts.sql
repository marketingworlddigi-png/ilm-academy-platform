-- Publish the website's course drafts in the Al Hikma dashboard, without changing anything the public website shows.
-- Paste ONE PART AT A TIME into the Supabase SQL editor and press Run (the editor shows only the last statement's result of a paste,
-- which is why each part is a single statement). Order: PART 1 (look) -> PART 2 (publish) -> PART 3 (check). PART 4 only to undo.
--
-- Why this cannot disturb the website
--   The website's course pages are written content (the 18 courses listed below). A course published in the dashboard is added to the
--   website only when its web address (slug) is NOT already one of those. A course that shares a slug with a written page is ignored by
--   the website completely: no second card, no changed text, no changed page, sitemap or llms.txt line. This script publishes ONLY drafts
--   whose slug is one of the 18 written slugs, so the public website stays exactly as it is.
--   What publishing DOES change is inside the dashboard: students can now be enrolled in these courses and open their lessons.
--
-- What it publishes
--   * Courses of the house academy (the Al Hikma academy), status "draft", not hidden, slug in the list below, with at least one lesson
--     (the database refuses to publish a course with no lesson).
--   * It marks each as approved by the system (review status "approved", no reviewer), as the SQL editor has no signed-in user. The
--     in-app review screen is the other way to do the same thing, one course at a time.
--   Anything else (a draft with a different slug, a course with no lessons, a course of another academy) is left alone and PART 1 says so.
--
-- Note: the imported lessons are the outline of what each course works on (titles only, no notes yet). Students will see that outline.

-- ===========================================================================================================================
-- PART 1: PREVIEW. Changes nothing. One row per draft of the house academy. "result" says what PART 2 will do with it.
-- ===========================================================================================================================
select c.slug, c.title, c.status::text as status,
       (select count(*) from public.lessons l where l.course_id = c.id) as lessons,
       (c.slug = any(array[
    'noorani-qaida', 'quran-reading', 'tajweed', 'quran-hifz',
    'daily-duas', 'forty-hadith', 'tafsir', 'arabic-for-the-quran',
    'arabic-language', 'seerah', 'salah', 'taharah',
    'islamic-beliefs', 'essentials-of-islam', 'islam-for-new-muslims', 'everyday-manners',
    'islamic-studies-for-women', 'umrah-rulings'
  ])) as same_as_website_page,
       case
         when not (c.slug = any(array[
    'noorani-qaida', 'quran-reading', 'tajweed', 'quran-hifz',
    'daily-duas', 'forty-hadith', 'tafsir', 'arabic-for-the-quran',
    'arabic-language', 'seerah', 'salah', 'taharah',
    'islamic-beliefs', 'essentials-of-islam', 'islam-for-new-muslims', 'everyday-manners',
    'islamic-studies-for-women', 'umrah-rulings'
  ])) then 'LEFT ALONE: not one of the website''s written courses, publishing would add a new card'
         when not exists (select 1 from public.lessons l where l.course_id = c.id) then 'LEFT ALONE: no lessons yet'
         else 'will be published' end as result
from public.courses c
join public.academies a on a.id = c.academy_id
where a.is_house and a.status = 'active' and a.deleted_at is null and c.deleted_at is null and c.status = 'draft'
order by c.slug;

-- ===========================================================================================================================
-- PART 2: PUBLISH. One statement, so every course is published or none is. Lists each course it published.
-- ===========================================================================================================================
update public.courses c
   set status = 'published', review_status = 'approved', reviewed_at = now()
  from public.academies a
 where a.id = c.academy_id and a.is_house and a.status = 'active' and a.deleted_at is null
   and c.deleted_at is null and c.status = 'draft'
   and c.slug = any(array[
    'noorani-qaida', 'quran-reading', 'tajweed', 'quran-hifz',
    'daily-duas', 'forty-hadith', 'tafsir', 'arabic-for-the-quran',
    'arabic-language', 'seerah', 'salah', 'taharah',
    'islamic-beliefs', 'essentials-of-islam', 'islam-for-new-muslims', 'everyday-manners',
    'islamic-studies-for-women', 'umrah-rulings'
  ])
   and exists (select 1 from public.lessons l where l.course_id = c.id)
returning c.slug, c.title, c.status::text as status, c.published_at;

-- ===========================================================================================================================
-- PART 3: CHECK. Changes nothing. Two numbers, read in one go:
--   1) how many courses from the website's written list are now published (expect 18; if fewer, PART 1 told you why for each one)
--   2) how many published courses the live website would add as an EXTRA card (expect 0; every published course shares a slug with a
--      written page, so none is added). Reads the same function the website reads.
-- ===========================================================================================================================
select 'published, same as a written website course (expect 18)' as what, count(*)::text as value
from public.courses c
join public.academies a on a.id = c.academy_id
where a.is_house and a.deleted_at is null and c.deleted_at is null and c.status = 'published'
  and c.slug = any(array[
    'noorani-qaida', 'quran-reading', 'tajweed', 'quran-hifz',
    'daily-duas', 'forty-hadith', 'tafsir', 'arabic-for-the-quran',
    'arabic-language', 'seerah', 'salah', 'taharah',
    'islamic-beliefs', 'essentials-of-islam', 'islam-for-new-muslims', 'everyday-manners',
    'islamic-studies-for-women', 'umrah-rulings'
  ])
union all
select 'would show on the website as an EXTRA card (expect 0)', count(*)::text
from public.site_courses() s
where s.slug <> all(array[
    'noorani-qaida', 'quran-reading', 'tajweed', 'quran-hifz',
    'daily-duas', 'forty-hadith', 'tafsir', 'arabic-for-the-quran',
    'arabic-language', 'seerah', 'salah', 'taharah',
    'islamic-beliefs', 'essentials-of-islam', 'islam-for-new-muslims', 'everyday-manners',
    'islamic-studies-for-women', 'umrah-rulings'
  ]);

-- ===========================================================================================================================
-- PART 4 (ONLY IF YOU CHANGE YOUR MIND): take the courses published by PART 2 back to drafts. Students already enrolled stay enrolled.
-- Every line below starts with two dashes on purpose: nothing here runs unless you delete the dashes yourself.
-- ===========================================================================================================================
-- update public.courses c
--    set status = 'draft', review_status = 'none', reviewed_at = null, published_at = null
--   from public.academies a
--  where a.id = c.academy_id and a.is_house and c.deleted_at is null and c.status = 'published' and c.reviewed_by is null and c.review_status = 'approved'
--    and c.slug = any(array['noorani-qaida', 'quran-reading', 'tajweed', 'quran-hifz', 'daily-duas', 'forty-hadith', 'tafsir', 'arabic-for-the-quran', 'arabic-language', 'seerah', 'salah', 'taharah', 'islamic-beliefs', 'essentials-of-islam', 'islam-for-new-muslims', 'everyday-manners', 'islamic-studies-for-women', 'umrah-rulings'])
-- returning c.slug, c.title, c.status::text as status;
