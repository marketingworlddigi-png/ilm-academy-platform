-- Migration 44: academy insights. One read-only function that gathers the numbers an owner needs to run the academy, in one place:
-- how many students and enrolments joined each week, how applications and questions are coming in and how fast they are answered,
-- how well classes are attended week by week and batch by batch, which students have missed most of their recent classes, how the
-- fees are going (collected this month against last, what is overdue), and the average of the students' reviews.
--
-- It reads only what already exists (migrations 25, 32, 33 and 42) and stores nothing, so there is nothing to keep in step and
-- nothing a student or visitor could change. It is for the owner and full administrators only: the figures cover every area, and
-- the "students to check on" list names people. Limited helpers and teachers see their own areas elsewhere.
-- Weeks start on Monday and follow Pakistan time (the same clock the fees use).
--
-- Honest limits: the platform does not record who visits an academy's public page, so there are no visitor or conversion figures.
-- Attendance counts only classes where the teacher marked it; an excused absence is left out of the rate.

create function public.academy_insights(p_academy uuid, p_weeks integer default 12) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_weeks integer := greatest(4, least(coalesce(p_weeks, 12), 26));
  v_today date := public.local_today();
  v_first date := date_trunc('week', v_today::timestamp)::date - 7 * (v_weeks - 1);
  v_from timestamptz := v_first::timestamp at time zone 'Asia/Karachi';
  v_90 timestamptz := (v_today - 89)::timestamp at time zone 'Asia/Karachi';
  v_8w timestamptz := (v_today - 55)::timestamp at time zone 'Asia/Karachi';
  r jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.academies where id = p_academy and deleted_at is null) then raise exception 'Academy not found' using errcode = 'P0002'; end if;

  select jsonb_build_object(
    'today', v_today,
    'students_now', (select count(*) from public.memberships where academy_id = p_academy and role = 'student' and status = 'active'),

    -- One row per week, oldest first, with a zero for a quiet week.
    'weeks', (
      select jsonb_agg(jsonb_build_object(
               'week', w.d, 'students', coalesce(s.n, 0), 'enrolments', coalesce(e.n, 0), 'applications', coalesce(a.n, 0),
               'questions', coalesce(q.n, 0), 'marked', coalesce(t.marked, 0), 'present', coalesce(t.present, 0)) order by w.d)
      from (select (v_first + 7 * g)::date as d from generate_series(0, v_weeks - 1) g) w
      left join (select date_trunc('week', m.created_at at time zone 'Asia/Karachi')::date as d, count(*) as n
                 from public.memberships m where m.academy_id = p_academy and m.role = 'student' and m.created_at >= v_from group by 1) s on s.d = w.d
      left join (select date_trunc('week', x.enrolled_at at time zone 'Asia/Karachi')::date as d, count(*) as n
                 from public.enrollments x join public.courses c on c.id = x.course_id
                 where c.academy_id = p_academy and x.enrolled_at >= v_from group by 1) e on e.d = w.d
      left join (select date_trunc('week', x.created_at at time zone 'Asia/Karachi')::date as d, count(*) as n
                 from public.admissions x where x.academy_id = p_academy and x.created_at >= v_from group by 1) a on a.d = w.d
      left join (select date_trunc('week', x.created_at at time zone 'Asia/Karachi')::date as d, count(*) as n
                 from public.enquiries x where x.academy_id = p_academy and x.created_at >= v_from group by 1) q on q.d = w.d
      left join (select date_trunc('week', s2.starts_at at time zone 'Asia/Karachi')::date as d, count(*) as marked,
                        count(*) filter (where x.status in ('present', 'late')) as present
                 from public.class_attendance x join public.class_sessions s2 on s2.id = x.session_id
                 where x.academy_id = p_academy and x.status <> 'excused' and s2.starts_at >= v_from group by 1) t on t.d = w.d),

    -- What became of the applications that arrived in the last 90 days (their state now), and how long a decision took.
    'applications', (
      select jsonb_build_object(
               'received', count(*), 'waiting', count(*) filter (where status = 'new'), 'contacted', count(*) filter (where status = 'contacted'),
               'approved', count(*) filter (where status = 'approved'), 'rejected', count(*) filter (where status = 'rejected'),
               'withdrawn', count(*) filter (where status = 'withdrawn'),
               'median_hours', round((percentile_cont(0.5) within group (order by extract(epoch from (decided_at - created_at)) / 3600.0)
                                      filter (where status in ('approved', 'rejected') and decided_at is not null))::numeric, 1))
      from public.admissions where academy_id = p_academy and created_at >= v_90),

    -- Anything that has been waiting more than three days for a reply.
    'waiting', jsonb_build_object(
      'applications', (select count(*) from public.admissions where academy_id = p_academy and status = 'new' and created_at < now() - interval '3 days'),
      'questions', (select count(*) from public.enquiries where academy_id = p_academy and status = 'new' and created_at < now() - interval '3 days')),

    -- Attendance by batch over the last eight weeks, lowest first, so the batches that need attention come first.
    'batches', (
      select coalesce(jsonb_agg(b order by (b ->> 'rate')::numeric, b ->> 'name'), '[]'::jsonb) from (
        select jsonb_build_object(
                 'id', ab.id, 'name', ab.name, 'course', k.title, 'status', ab.status,
                 'students', (select count(*) from public.batch_students bs where bs.batch_id = ab.id and bs.status = 'active'),
                 'classes', count(distinct s2.id), 'marked', count(*),
                 'present', count(*) filter (where x.status in ('present', 'late')),
                 'rate', round(100.0 * count(*) filter (where x.status in ('present', 'late')) / count(*), 0)) as b
        from public.class_attendance x
        join public.class_sessions s2 on s2.id = x.session_id
        join public.academy_batches ab on ab.id = x.batch_id
        left join public.courses k on k.id = ab.course_id
        where x.academy_id = p_academy and x.status <> 'excused' and s2.starts_at >= v_8w and ab.status <> 'archived'
        group by ab.id, ab.name, ab.status, k.title
        order by count(*) filter (where x.status in ('present', 'late')) * 1.0 / count(*), ab.name
        limit 30) z),

    -- Students who were absent from three or more of their last five marked classes in a batch (within eight weeks), with any overdue fees.
    'check_in', (
      select coalesce(jsonb_agg(c order by (c ->> 'absent')::int desc, c ->> 'name'), '[]'::jsonb) from (
        select jsonb_build_object(
                 'student_id', l.student_id, 'name', coalesce(nullif(pr.full_name, ''), 'A student'), 'batch', ab.name,
                 'absent', l.absent, 'of', l.total,
                 'overdue_paisa', coalesce((select sum(f.balance_paisa) from public.fee_rows(p_academy, l.student_id) f where f.state = 'overdue'), 0)) as c
        from (
          select z.student_id, z.batch_id, count(*) filter (where z.status = 'absent') as absent, count(*) as total
          from (
            select x.student_id, x.batch_id, x.status,
                   row_number() over (partition by x.student_id, x.batch_id order by s2.starts_at desc) as rn
            from public.class_attendance x
            join public.class_sessions s2 on s2.id = x.session_id
            where x.academy_id = p_academy and x.status <> 'excused' and s2.starts_at >= v_8w) z
          where z.rn <= 5
          group by z.student_id, z.batch_id
          having count(*) >= 3 and count(*) filter (where z.status = 'absent') >= 3) l
        join public.academy_batches ab on ab.id = l.batch_id and ab.status <> 'archived'
        join public.batch_students bs on bs.batch_id = l.batch_id and bs.student_id = l.student_id and bs.status = 'active'
        join public.memberships m on m.academy_id = p_academy and m.user_id = l.student_id and m.role = 'student' and m.status = 'active'
        left join public.profiles pr on pr.id = l.student_id
        limit 25) y),

    -- Fees: what came in over the last 30 days against the 30 before, and what is overdue now.
    'fees', jsonb_build_object(
      'collected_30d', (select coalesce(sum(p.amount_paisa), 0) from public.fee_payments p
                        where p.academy_id = p_academy and p.status = 'approved' and p.paid_on > v_today - 30 and p.paid_on <= v_today),
      'collected_prev_30d', (select coalesce(sum(p.amount_paisa), 0) from public.fee_payments p
                             where p.academy_id = p_academy and p.status = 'approved' and p.paid_on > v_today - 60 and p.paid_on <= v_today - 30),
      'overdue_paisa', (select coalesce(sum(f.balance_paisa), 0) from public.fee_rows(p_academy) f where f.state = 'overdue'),
      'overdue_fees', (select count(*) from public.fee_rows(p_academy) f where f.state = 'overdue'),
      'overdue_students', (select count(distinct f.student_id) from public.fee_rows(p_academy) f where f.state = 'overdue')),

    -- The students' own reviews (hidden ones left out).
    'reviews', (select jsonb_build_object('count', count(*), 'average', round(avg(rating)::numeric, 1))
                from public.academy_reviews where academy_id = p_academy and not hidden)
  ) into r;
  return r;
end $$;

revoke all on function public.academy_insights(uuid, integer) from public, anon;
grant execute on function public.academy_insights(uuid, integer) to authenticated;
