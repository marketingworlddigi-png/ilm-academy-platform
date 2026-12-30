-- Migration 65 for the Ilm Academy Platform: the Team page keeps an "Emailed" tag on an invitation after its email is sent.
-- Paste all of this into the Supabase SQL editor and run it. It is safe to run twice.

-- ===== 20261231000065_invite_emailed.sql =====
-- Migration 65: remember that a team invitation was emailed.
-- After "Email the link" the Team page shows an "Emailed" tag on that person's row in "Waiting to accept" instead of a note at the top.
-- The tag needs one fact kept with the invitation: when its email was last sent. Only the academy's own staff (or a platform admin)
-- may record it, and only on an invitation that is still waiting. Nothing about the link itself is stored or changed.

alter table public.academy_invites add column if not exists emailed_at timestamptz;

create or replace function public.mark_invite_emailed(p_invite uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  i public.academy_invites%rowtype;
begin
  select * into i from public.academy_invites where id = p_invite for update;
  if not found or not (public.is_super_admin() or public.is_academy_staff(i.academy_id)) then
    raise exception 'Invitation not found' using errcode = 'P0002';
  end if;
  update public.academy_invites set emailed_at = now() where id = p_invite and status = 'pending';
end;
$$;

revoke execute on function public.mark_invite_emailed(uuid) from public, anon;
grant execute on function public.mark_invite_emailed(uuid) to authenticated;
