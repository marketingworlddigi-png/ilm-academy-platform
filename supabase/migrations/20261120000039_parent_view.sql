-- Migration 39: the parent view. A parent or guardian signs in with their own account and sees how their child is doing: attendance, fees and
-- published report cards. It is read only: a parent cannot pay, enrol, message or change anything.
--
-- How a parent is linked: the academy (the owner, a full administrator, or a helper with the "students" scope) creates a one-time code for a
-- student and gives it to the parent, for example on WhatsApp. The parent signs in, enters the code, and the link is made. A code works once
-- and lapses after 14 days. A student can have up to four parents or guardians linked at a time. The academy, or the parent, can end a link at
-- any time. A parent loses sight of a child at once if the student is suspended or removed, or if the academy's plan stops including the view.
--
-- Plan: this is a paid feature. It is on for Growth and Scale and off for Starter; the platform administrator can change it per plan.
--
-- Clients can read nothing from these tables except the academy's own staff, who may list the links. A parent only ever reads through
-- functions that first prove the link is active, so one parent can never reach another family's child.

-- ------------------------------------------------------------------ 1. plan feature flag
alter table public.academy_plans add column parent_view boolean not null default false;
update public.academy_plans set parent_view = true where code in ('growth', 'scale');

-- ------------------------------------------------------------------ 2. tables
create table public.parent_links (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  parent_id uuid references auth.users (id) on delete cascade,
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  relation text not null default 'guardian' check (relation in ('father', 'mother', 'guardian')),
  status text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  claimed_at timestamptz,
  revoked_at timestamptz,
  check (status <> 'active' or parent_id is not null)
);
create index parent_links_student_idx on public.parent_links (academy_id, student_id);
create index parent_links_parent_idx on public.parent_links (parent_id) where status = 'active';
create unique index parent_links_one_active_idx on public.parent_links (academy_id, student_id, parent_id) where status = 'active';

-- Wrong codes entered, so a stranger cannot guess their way in. Nobody reads this table from a client.
create table public.parent_claim_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index parent_claim_attempts_user_idx on public.parent_claim_attempts (user_id, at);

alter table public.parent_links enable row level security;
alter table public.parent_claim_attempts enable row level security;
create policy parent_links_staff_read on public.parent_links for select to authenticated
  using (public.is_super_admin() or public.has_scope(academy_id, 'students'));
revoke all on public.parent_links, public.parent_claim_attempts from anon, authenticated;
grant select on public.parent_links to authenticated;

-- ------------------------------------------------------------------ 3. internal helpers
-- Is the parent view switched on for this academy right now? Active academy, and a plan that includes it.
create function public.academy_has_parent_view(p_academy uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p.parent_view
    from public.academy_subscriptions s
    join public.academy_plans p on p.id = s.plan_id
    join public.academies a on a.id = s.academy_id
    where s.academy_id = p_academy and a.status = 'active' and a.deleted_at is null
  ), false);
$$;

-- The one place that decides whether the signed-in person may see a child: an active link, the plan, and a student who is still active.
create function public.parent_link_access(p_link uuid) returns table (academy_id uuid, student_id uuid)
language sql stable security definer set search_path = '' as $$
  select l.academy_id, l.student_id
  from public.parent_links l
  where l.id = p_link and l.parent_id = auth.uid() and l.status = 'active'
    and public.academy_has_parent_view(l.academy_id)
    and exists (select 1 from public.memberships m where m.academy_id = l.academy_id and m.user_id = l.student_id and m.role = 'student' and m.status = 'active');
$$;
revoke all on function public.academy_has_parent_view(uuid), public.parent_link_access(uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ 4. linking
create function public.create_parent_link(p_academy uuid, p_student uuid, p_relation text default 'guardian') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_rel text := coalesce(nullif(trim(p_relation), ''), 'guardian');
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea; v_code text; v_i integer; v_try integer := 0; v_n integer; v_row public.parent_links;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.has_scope(p_academy, 'students')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if v_rel not in ('father', 'mother', 'guardian') then raise exception 'Choose father, mother or guardian' using errcode = '22023'; end if;
  if not exists (select 1 from public.memberships m where m.academy_id = p_academy and m.user_id = p_student and m.role = 'student' and m.status = 'active') then
    raise exception 'That person is not an active student of this academy' using errcode = 'P0002';
  end if;
  if not (public.is_super_admin() or public.academy_has_parent_view(p_academy)) then
    raise exception 'Your plan does not include the parent view. Upgrade your plan to use it.' using errcode = '53400';
  end if;
  select count(*) into v_n from public.parent_links l
  where l.academy_id = p_academy and l.student_id = p_student and (l.status = 'active' or (l.status = 'pending' and l.expires_at > now()));
  if v_n >= 4 then raise exception 'A student can have up to 4 parents or guardians linked at a time. End one link first.' using errcode = '53400'; end if;

  loop
    v_try := v_try + 1;
    v_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    v_code := '';
    -- bytes 6 and 8 of a uuid carry fixed version bits, so they are skipped; 256 divides evenly by 32, so every letter is equally likely
    foreach v_i in array array[0, 1, 2, 3, 4, 5, 9, 10] loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, v_i) % 32) + 1, 1);
    end loop;
    begin
      insert into public.parent_links (academy_id, student_id, code, relation, created_by) values (p_academy, p_student, v_code, v_rel, auth.uid()) returning * into v_row;
      exit;
    exception when unique_violation then
      if v_try >= 5 then raise; end if;
    end;
  end loop;

  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'parent.code_created', 'parent_link', v_row.id::text, jsonb_build_object('student_id', p_student, 'relation', v_rel));
  return jsonb_build_object('id', v_row.id, 'code', v_row.code, 'expires_at', v_row.expires_at);
end $$;

-- The parent enters the code. Returns the new link's id, or null when the code is not valid (wrong, used, lapsed, or the academy no longer offers it).
create function public.claim_parent_link(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_row public.parent_links; v_recent integer;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  delete from public.parent_claim_attempts a where a.user_id = auth.uid() and a.at < now() - interval '1 hour';
  select count(*) into v_recent from public.parent_claim_attempts a where a.user_id = auth.uid();
  if v_recent >= 8 then raise exception 'Too many wrong codes. Wait an hour, then try again.' using errcode = '53400'; end if;

  select * into v_row from public.parent_links l where l.code = v_code and l.status = 'pending' and l.expires_at > now() for update;
  if not found
     or not public.academy_has_parent_view(v_row.academy_id)
     or not exists (select 1 from public.memberships m where m.academy_id = v_row.academy_id and m.user_id = v_row.student_id and m.role = 'student' and m.status = 'active') then
    insert into public.parent_claim_attempts (user_id) values (auth.uid());
    return null;
  end if;
  if v_row.student_id = auth.uid() then
    raise exception 'This code is for a parent or guardian. You cannot link your own account to yourself.' using errcode = '22023';
  end if;
  if exists (select 1 from public.parent_links l where l.academy_id = v_row.academy_id and l.student_id = v_row.student_id and l.parent_id = auth.uid() and l.status = 'active') then
    raise exception 'You are already linked to this student' using errcode = '23505';
  end if;

  update public.parent_links set parent_id = auth.uid(), status = 'active', claimed_at = now() where id = v_row.id;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), v_row.academy_id, 'parent.linked', 'parent_link', v_row.id::text, jsonb_build_object('student_id', v_row.student_id, 'relation', v_row.relation));
  return v_row.id;
end $$;

-- Ends a link or withdraws an unused code. The academy's staff may do it, and so may the parent for their own link.
create function public.revoke_parent_link(p_link uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_row public.parent_links;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select * into v_row from public.parent_links l where l.id = p_link and l.status <> 'revoked';
  if not found then raise exception 'That link was not found' using errcode = 'P0002'; end if;
  if not (public.is_super_admin() or public.has_scope(v_row.academy_id, 'students') or v_row.parent_id = auth.uid()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.parent_links set status = 'revoked', revoked_at = now() where id = p_link;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), v_row.academy_id, 'parent.link_ended', 'parent_link', p_link::text, jsonb_build_object('student_id', v_row.student_id, 'was', v_row.status));
end $$;

-- ------------------------------------------------------------------ 5. for the academy: who is linked, and the codes still waiting
create function public.parent_link_list(p_academy uuid)
returns table (link_id uuid, student_id uuid, student_name text, parent_id uuid, parent_name text, relation text, status text, code text,
               expires_at timestamptz, claimed_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_super_admin() or public.has_scope(p_academy, 'students')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
  select l.id, l.student_id, coalesce(nullif(sp.full_name, ''), 'Student'), l.parent_id, case when l.parent_id is null then null else coalesce(nullif(pp.full_name, ''), 'Parent') end,
         l.relation,
         case when l.status = 'pending' and l.expires_at <= now() then 'expired' else l.status end,
         case when l.status = 'pending' and l.expires_at > now() then l.code end,
         l.expires_at, l.claimed_at, l.created_at
  from public.parent_links l
  left join public.profiles sp on sp.id = l.student_id
  left join public.profiles pp on pp.id = l.parent_id
  where l.academy_id = p_academy and l.status <> 'revoked'
  order by lower(coalesce(nullif(sp.full_name, ''), 'Student')), l.created_at desc
  limit 1000;
end $$;

-- ------------------------------------------------------------------ 6. for the parent
-- The children linked to the signed-in account. "available" is false when the academy's plan or the student's standing means nothing can be shown now.
create function public.my_children()
returns table (link_id uuid, academy_id uuid, academy_name text, academy_slug text, student_id uuid, student_name text, relation text, available boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  return query
  select l.id, l.academy_id, a.name, a.slug, l.student_id, coalesce(nullif(pr.full_name, ''), 'Student'), l.relation,
         public.academy_has_parent_view(l.academy_id)
           and exists (select 1 from public.memberships m where m.academy_id = l.academy_id and m.user_id = l.student_id and m.role = 'student' and m.status = 'active')
  from public.parent_links l
  join public.academies a on a.id = l.academy_id and a.deleted_at is null
  left join public.profiles pr on pr.id = l.student_id
  where l.parent_id = auth.uid() and l.status = 'active'
  order by lower(coalesce(nullif(pr.full_name, ''), 'Student')), a.name;
end $$;

create function public.parent_child_attendance(p_link uuid)
returns table (batch_id uuid, batch_name text, held integer, present integer, late integer, absent integer, excused integer, percent integer, next_class timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_academy uuid; v_student uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select x.academy_id, x.student_id into v_academy, v_student from public.parent_link_access(p_link) x;
  if v_academy is null then return; end if;
  return query
  select t.batch_id, t.name, t.held, t.present, t.late, t.absent, t.excused,
         case when t.present + t.late + t.absent = 0 then null else round(100.0 * (t.present + t.late) / (t.present + t.late + t.absent))::integer end,
         t.next_class
  from (
    select b.id as batch_id, b.name,
           (select count(*)::integer from public.class_sessions cs where cs.batch_id = b.id and cs.status = 'held') as held,
           count(*) filter (where a.status = 'present')::integer as present, count(*) filter (where a.status = 'late')::integer as late,
           count(*) filter (where a.status = 'absent')::integer as absent, count(*) filter (where a.status = 'excused')::integer as excused,
           (select min(cs.starts_at) from public.class_sessions cs where cs.batch_id = b.id and cs.status = 'scheduled' and cs.ends_at > now()) as next_class
    from public.batch_students bs
    join public.academy_batches b on b.id = bs.batch_id and b.academy_id = v_academy and b.status <> 'archived'
    left join public.class_attendance a on a.batch_id = b.id and a.student_id = bs.student_id
    where bs.student_id = v_student and bs.status = 'active'
    group by b.id, b.name
  ) t
  order by t.name;
end $$;

create function public.parent_child_fees(p_link uuid)
returns table (fee_id uuid, title text, installment_no integer, installment_of integer, amount_paisa integer, discount_paisa integer, net_paisa integer,
               paid_paisa bigint, pending_paisa bigint, balance_paisa bigint, due_on date, state text, note text)
language plpgsql stable security definer set search_path = '' as $$
declare v_academy uuid; v_student uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select x.academy_id, x.student_id into v_academy, v_student from public.parent_link_access(p_link) x;
  if v_academy is null then return; end if;
  return query
  select r.fee_id, r.title, r.installment_no, r.installment_of, r.amount_paisa, r.discount_paisa, r.net_paisa, r.paid_paisa, r.pending_paisa, r.balance_paisa, r.due_on, r.state, r.note
  from public.fee_rows(v_academy, v_student) r
  where r.state <> 'cancelled'
  order by (r.state = 'paid'), r.due_on, r.installment_no;
end $$;

create function public.parent_child_report_cards(p_link uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_academy uuid; v_student uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select x.academy_id, x.student_id into v_academy, v_student from public.parent_link_access(p_link) x;
  if v_academy is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(public.report_card_json(t.id, v_student) order by t.ends_on desc, t.created_at desc)
    from public.report_terms t
    where t.academy_id = v_academy and t.status = 'published'
      and exists (select 1 from public.report_marks m join public.report_assessments a on a.id = m.assessment_id
                  where a.term_id = t.id and m.student_id = v_student and (m.marks is not null or m.absent))
  ), '[]'::jsonb);
end $$;

revoke execute on function
  public.create_parent_link(uuid, uuid, text), public.claim_parent_link(text), public.revoke_parent_link(uuid), public.parent_link_list(uuid), public.my_children(),
  public.parent_child_attendance(uuid), public.parent_child_fees(uuid), public.parent_child_report_cards(uuid)
from public, anon;
grant execute on function
  public.create_parent_link(uuid, uuid, text), public.claim_parent_link(text), public.revoke_parent_link(uuid), public.parent_link_list(uuid), public.my_children(),
  public.parent_child_attendance(uuid), public.parent_child_fees(uuid), public.parent_child_report_cards(uuid)
to authenticated;
