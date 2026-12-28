-- Remove the test course and the test batch ("ZZ Test Course", "ZZ Test Batch (delete me)") from the live Supabase project.
-- Paste ONE PART AT A TIME into the Supabase SQL editor and press Run (the editor shows only the last statement's result of a paste).
-- Order: PART 1 (look) -> PART 2 (remove the course) -> PART 3 (remove the batch) -> PART 4 (check). PART 5 only to undo the course.
--
-- What it does, exactly
--   * The test COURSE is hidden the way the app itself removes a course: its row stays and gets a deleted_at time and the status
--     "archived". Every list in the app, the dashboard and the website skips such a row, so it is gone for everyone. (A real DELETE is not
--     used on purpose: lessons, enrollments and the fees ledger point at courses and the database refuses to erase what others point at.)
--   * The test BATCH is really deleted, together with what belongs only to it: its student list, its class sessions and attendance.
--     A fee that was charged to that batch is never deleted; it just stops pointing at the batch. If any fee points at the batch, PART 3
--     refuses to touch it and PART 1 shows the count, so nothing money-related is ever removed by this script.
--   * Only titles that START with "ZZ Test Course" and names that START with "ZZ Test Batch" match, so real content cannot match by accident.
--   * Test STUDENTS ("ZZ Test Student ... (delete me)") are a separate thing and are not touched here.

-- ===========================================================================================================================
-- PART 1: PREVIEW. Changes nothing. Lists what PART 2 and PART 3 will remove. Check that every row is really test content.
-- ===========================================================================================================================
select 'course' as kind, c.id, c.title as name, c.status::text as status,
       (select count(*) from public.enrollments e where e.course_id = c.id) as students_or_enrolled,
       (select count(*) from public.student_fees f where f.course_id = c.id) as fees_pointing_at_it
from public.courses c
where c.deleted_at is null and c.title ilike 'ZZ Test Course%'
union all
select 'batch', b.id, b.name, b.status::text,
       (select count(*) from public.batch_students s where s.batch_id = b.id),
       (select count(*) from public.student_fees f where f.batch_id = b.id)
from public.academy_batches b
where b.name ilike 'ZZ Test Batch%'
order by 1, 3;

-- ===========================================================================================================================
-- PART 2: REMOVE THE COURSE (hide it). One statement. Lists the course it hid.
-- ===========================================================================================================================
update public.courses
   set deleted_at = now(), status = 'archived'
 where deleted_at is null and title ilike 'ZZ Test Course%'
returning id, title, slug, status::text as status;

-- ===========================================================================================================================
-- PART 3: REMOVE THE BATCH (delete it). One statement. Skips any batch that a fee points at. Lists the batch it deleted.
-- ===========================================================================================================================
delete from public.academy_batches b
 where b.name ilike 'ZZ Test Batch%'
   and not exists (select 1 from public.student_fees f where f.batch_id = b.id)
returning b.id, b.name;

-- ===========================================================================================================================
-- PART 4: CHECK. Changes nothing. After PART 2 and PART 3 this must return no rows.
-- ===========================================================================================================================
select 'course still visible' as problem, c.id, c.title as name
from public.courses c
where c.deleted_at is null and c.title ilike 'ZZ Test Course%'
union all
select 'batch still there', b.id, b.name
from public.academy_batches b
where b.name ilike 'ZZ Test Batch%';

-- ===========================================================================================================================
-- PART 5 (ONLY IF YOU CHANGE YOUR MIND ABOUT THE COURSE): bring it back as a draft. A deleted batch cannot be brought back.
-- ===========================================================================================================================
-- update public.courses set deleted_at = null, status = 'draft'
--  where deleted_at is not null and title ilike 'ZZ Test Course%'
-- returning id, title, status::text as status;
