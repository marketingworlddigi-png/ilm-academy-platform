-- Hide the QA test academy and everything in it (its books, its course) in the live Supabase project "education-platform".
-- Paste ONE PART AT A TIME into the Supabase SQL editor and press Run. The editor shows only the result of the last statement in a paste,
-- which is why each part is a single statement.
--
-- What "hide" means here
--   The app itself never erases a book, a course or an academy. It hides it: the row stays and gets a deleted_at time, and a status
--   of "archived" (books, courses) or "suspended" (academy). Every list and page in the app already skips rows with a deleted_at, so a
--   hidden row is gone from the site and from the home page. This script does exactly the same thing, so it is the supported way to remove
--   content, and it can be undone (see PART 4). A real DELETE is not used on purpose: lessons, enrollments and the fees ledger point
--   at courses and academies and the database refuses to erase rows that others still point at (the ledger cannot be erased at all).
--
-- What it touches
--   * The academy whose slug is exactly "qa-test-academy" (name "QA Test Academy"), and every book and course that belongs to it.
--   * Any other book or course whose title contains "QA Test" or "delete before launch" (a course also if its slug starts "qa-test-").
--   Real content cannot match those by accident. PART 1 shows the exact list before anything changes.
--   Lessons, enrollments and similar rows inside the QA academy are not touched; nothing shows them once the academy and course are hidden.
--
-- What it does NOT do
--   * It does not remove a book's file from Supabase Storage. PART 2 prints the file names; delete them in
--     Dashboard > Storage > resources-private if you want the space back. (Books kept as a Google Drive link have no stored file.)
--
-- Order: PART 1 (look) -> PART 2 (hide) -> PART 3 (check). PART 4 only if you change your mind.

-- ===========================================================================================================================
-- PART 1: PREVIEW. Changes nothing. Lists what PART 2 will hide. Check that every row is really QA test content.
-- The last column says why a row is listed: "in the QA academy" or "title says QA test".
-- ===========================================================================================================================
select 'academy' as kind, a.id, a.name as name, a.slug as slug, a.status::text as status, null::text as stored_file, 'the QA academy itself' as why
from public.academies a
where a.deleted_at is null and a.slug = 'qa-test-academy'
union all
select 'book', r.id, r.title, null, r.status::text, r.storage_path,
       case when r.academy_id in (select id from public.academies where slug = 'qa-test-academy') then 'in the QA academy' else 'title says QA test' end
from public.resources r
where r.deleted_at is null
  and (r.title ilike '%QA Test%' or r.title ilike '%delete before launch%'
       or r.academy_id in (select id from public.academies where slug = 'qa-test-academy'))
union all
select 'course', c.id, c.title, c.slug, c.status::text, null,
       case when c.academy_id in (select id from public.academies where slug = 'qa-test-academy') then 'in the QA academy' else 'title says QA test' end
from public.courses c
where c.deleted_at is null
  and (c.title ilike '%QA Test%' or c.title ilike '%delete before launch%' or c.slug like 'qa-test-%'
       or c.academy_id in (select id from public.academies where slug = 'qa-test-academy'))
order by 1, 3;

-- ===========================================================================================================================
-- PART 1B (OPTIONAL LOOK): anything else that has "test", "demo", "sample" or "dummy" in its name. Changes nothing and PART 2 does NOT hide
-- these. If one of them is also test content, tell me its title and I will add it, or hide it from the app's own admin screen.
-- ===========================================================================================================================
select 'book' as kind, r.id, r.title as name, r.status::text as status, a.name as academy
from public.resources r
left join public.academies a on a.id = r.academy_id
where r.deleted_at is null
  and (r.title ilike '%test%' or r.title ilike '%demo%' or r.title ilike '%sample%' or r.title ilike '%dummy%')
  and not (r.title ilike '%QA Test%' or r.title ilike '%delete before launch%'
           or coalesce(r.academy_id in (select id from public.academies where slug = 'qa-test-academy'), false))
union all
select 'course', c.id, c.title, c.status::text, a.name
from public.courses c
join public.academies a on a.id = c.academy_id
where c.deleted_at is null
  and (c.title ilike '%test%' or c.title ilike '%demo%' or c.title ilike '%sample%' or c.title ilike '%dummy%')
  and not (c.title ilike '%QA Test%' or c.title ilike '%delete before launch%' or c.slug like 'qa-test-%'
           or c.academy_id in (select id from public.academies where slug = 'qa-test-academy'))
union all
select 'academy', a.id, a.name, a.status::text, a.slug
from public.academies a
where a.deleted_at is null
  and (a.name ilike '%test%' or a.name ilike '%demo%' or a.slug like 'qa-%' or a.slug like 'zz-%')
  and a.slug <> 'qa-test-academy'
order by 1, 3;

-- ===========================================================================================================================
-- PART 2: HIDE the QA academy, its books and its course (as the app's own delete does). One statement, so it all happens or none of it does.
-- The result lists every row it hid, with the stored file name of each book so you can delete the file from Storage if you like.
-- ===========================================================================================================================
with hidden_books as (
  update public.resources
     set deleted_at = now(), status = 'archived'
   where deleted_at is null
     and (title ilike '%QA Test%' or title ilike '%delete before launch%'
          or academy_id in (select id from public.academies where slug = 'qa-test-academy'))
  returning id, title, storage_path
),
hidden_courses as (
  update public.courses
     set deleted_at = now(), status = 'archived'
   where deleted_at is null
     and (title ilike '%QA Test%' or title ilike '%delete before launch%' or slug like 'qa-test-%'
          or academy_id in (select id from public.academies where slug = 'qa-test-academy'))
  returning id, title, slug
),
hidden_academy as (
  update public.academies
     set status = 'suspended', deleted_at = now()
   where deleted_at is null and slug = 'qa-test-academy'
  returning id, name, slug
)
select 'academy hidden' as result, id, name as title, slug as extra from hidden_academy
union all
select 'book hidden', id, title, storage_path from hidden_books
union all
select 'course hidden', id, title, slug from hidden_courses
order by 1, 3;

-- ===========================================================================================================================
-- PART 3: CHECK. Changes nothing. After PART 2 this must return no rows. Rows that have a deleted_at are hidden, so they are not shown.
-- ===========================================================================================================================
select 'academy still visible' as problem, a.id, a.name as name
from public.academies a
where a.deleted_at is null and a.slug = 'qa-test-academy'
union all
select 'book still visible', r.id, r.title
from public.resources r
where r.deleted_at is null
  and (r.title ilike '%QA Test%' or r.title ilike '%delete before launch%'
       or r.academy_id in (select id from public.academies where slug = 'qa-test-academy'))
union all
select 'course still visible', c.id, c.title
from public.courses c
where c.deleted_at is null
  and (c.title ilike '%QA Test%' or c.title ilike '%delete before launch%' or c.slug like 'qa-test-%'
       or c.academy_id in (select id from public.academies where slug = 'qa-test-academy'));

-- ===========================================================================================================================
-- PART 4 (ONLY IF YOU CHANGE YOUR MIND): bring the hidden QA rows back. Books and courses come back as drafts, not published, so nothing goes
-- live by itself; the academy comes back as active.
-- ===========================================================================================================================
-- with back_academy as (
--   update public.academies set deleted_at = null, status = 'active'
--    where deleted_at is not null and slug = 'qa-test-academy'
--   returning id, name
-- ),
-- back_books as (
--   update public.resources set deleted_at = null, status = 'draft'
--    where deleted_at is not null
--      and (title ilike '%QA Test%' or title ilike '%delete before launch%'
--           or academy_id in (select id from public.academies where slug = 'qa-test-academy'))
--   returning id, title
-- ),
-- back_courses as (
--   update public.courses set deleted_at = null, status = 'draft'
--    where deleted_at is not null
--      and (title ilike '%QA Test%' or title ilike '%delete before launch%' or slug like 'qa-test-%'
--           or academy_id in (select id from public.academies where slug = 'qa-test-academy'))
--   returning id, title
-- )
-- select 'academy restored' as result, id, name as title from back_academy
-- union all select 'book restored', id, title from back_books
-- union all select 'course restored', id, title from back_courses;
