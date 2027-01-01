-- Migration 70 for the Ilm Academy Platform: teachers and administrators wait for the same ten-minute class window as students.
-- Paste all of this into the Supabase SQL editor and run it. It is safe to run twice.

-- ===== 20261231000070_class_join_same_window_for_teachers.sql =====
-- One call does everything the join page needs. state is one of:
--   open       the link is returned (from p_minutes_before minutes before the start, for students, teachers and administrators alike;
--              a student until the class ends, a teacher or anyone who runs the class even after it, so a lesson that runs over can be re-entered);
--   early      it is too soon: the window has not opened yet (no link is returned), whoever is asking;
--   ended      a student came after the class ended;
--   cancelled  the class was cancelled;
--   no_link    nobody has added a meeting link to this class or its batch yet;
--   not_found  no such class, or it is not one of this person's classes (the two look the same on purpose).
-- Migration 68 let teachers and administrators in at any time, so "Start class" worked days before the lesson. From now on they wait for the
-- same ten minutes as a student. Nothing else changes: who may ask, what is recorded, and what comes back.
create or replace function public.class_join(p_session uuid, p_minutes_before integer default 10) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s public.class_sessions%rowtype; b public.academy_batches%rowtype;
  v_host boolean; v_link text; v_state text; v_before integer := greatest(0, least(coalesce(p_minutes_before, 10), 60));
begin
  if auth.uid() is null then raise exception 'Sign in to continue' using errcode = '28000'; end if;
  select * into s from public.class_sessions where id = p_session;
  if not found then return jsonb_build_object('state', 'not_found'); end if;
  select * into b from public.academy_batches where id = s.batch_id;
  v_host := public.is_super_admin() or public.can_run_batch(s.batch_id);
  if not v_host and not public.can_see_batch(s.batch_id) then return jsonb_build_object('state', 'not_found'); end if;

  v_link := coalesce(s.join_url, b.join_url);
  if s.status = 'cancelled' then v_state := 'cancelled';
  elsif now() < s.starts_at - make_interval(mins => v_before) then v_state := 'early';
  elsif not v_host and now() > s.ends_at then v_state := 'ended';
  elsif v_link is null then v_state := 'no_link';
  else v_state := 'open';
  end if;

  if v_state = 'open' and not v_host then
    insert into public.class_joins (session_id, user_id, batch_id, academy_id) values (s.id, auth.uid(), s.batch_id, s.academy_id)
    on conflict (session_id, user_id) do nothing;
  end if;

  return jsonb_build_object(
    'state', v_state, 'link', case when v_state = 'open' then v_link end, 'host', v_host,
    'title', s.title, 'batch', b.name, 'starts_at', s.starts_at, 'ends_at', s.ends_at);
end $$;

revoke all on function public.class_join(uuid, integer) from public, anon;
grant execute on function public.class_join(uuid, integer) to authenticated;
