-- Migration 69 for the Ilm Academy Platform: students who were put in a batch before migration 67 are enrolled in the batch's course.
-- Paste all of this into the Supabase SQL editor and run it. It is safe to run twice (the second run enrols nobody).

-- ===== 20261231000069_backfill_batch_enrollments.sql =====
-- Migration 69: students who were put in a batch before migration 67 are enrolled in the batch's course.
-- Before migration 67, "Add students" on a batch page wrote only the batch roster. Those students are in the batch but not in the
-- course, so the course's Enrolled number is too low and the course never shows in their account. Migration 67 fixed every new add;
-- this repairs the ones already there, once.
--
-- The rule is narrow on purpose: only a student who is active in a batch (not archived) that has a live course, and who has NO
-- enrolment row at all for that course. Anyone who withdrew or was removed from the course has a row, so they are left exactly as
-- they are. If the course is full or the student's membership is suspended, that one student is skipped and the rest carry on.
-- Nobody is moved between batches (the fill-automatically rule is switched off while it runs).

create or replace function public.repair_batch_enrollments(p_academy uuid default null)
returns table (enrolled integer, left_alone integer)
language plpgsql security definer set search_path = '' as $$
declare r record; v_ok integer := 0; v_skip integer := 0;
begin
  perform set_config('app.skip_auto_batch', '1', true);
  for r in
    select distinct b.course_id, bs.student_id
    from public.batch_students bs
    join public.academy_batches b on b.id = bs.batch_id and b.status <> 'archived' and b.course_id is not null
    join public.courses c on c.id = b.course_id and c.deleted_at is null
    where bs.status = 'active'
      and (p_academy is null or b.academy_id = p_academy)
      and not exists (select 1 from public.enrollments e where e.course_id = b.course_id and e.user_id = bs.student_id)
  loop
    begin
      perform public.enroll_user(r.course_id, r.student_id);
      v_ok := v_ok + 1;
    exception when others then
      v_skip := v_skip + 1;
    end;
  end loop;
  perform set_config('app.skip_auto_batch', '', true);
  return query select v_ok, v_skip;
end $$;
-- Run from the SQL editor (or a migration) only. Nobody signed in to the site can call it.
revoke execute on function public.repair_batch_enrollments(uuid) from public, anon, authenticated;

-- The one-time repair. It answers with how many students were enrolled and how many were left alone.
select * from public.repair_batch_enrollments(null);
