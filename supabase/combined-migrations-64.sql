-- Migration 64 for the Ilm Academy Platform: the invitation page, sign-in and registration say which academy and role the link is for.
-- Paste all of this into the Supabase SQL editor and run it. It is safe to run twice.

-- ===== 20261231000064_invite_preview.sql =====
-- Migration 64: say what a team invitation is for, before the person signs in.
-- The invitation page shows "<academy> invited you to join as a teacher" and the sign-in and registration pages carry the same words.
-- The link is a secret that only the invited person holds, so the answer is limited to the academy's name, the role and the state of the
-- link. It never returns the email address, the person who invited, or anything about the academy's students.

create or replace function public.invite_preview(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i public.academy_invites%rowtype; a public.academies%rowtype; v_state text;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return jsonb_build_object('state', 'unknown'); end if;
  select * into i from public.academy_invites where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  if not found then return jsonb_build_object('state', 'unknown'); end if;
  select * into a from public.academies where id = i.academy_id;
  if not found or a.deleted_at is not null then return jsonb_build_object('state', 'unknown'); end if;
  v_state := case
    when i.status = 'accepted' then 'used'
    when i.status = 'revoked' then 'revoked'
    when i.expires_at < now() then 'expired'
    when a.status <> 'active' then 'closed'
    else 'ok'
  end;
  return jsonb_build_object(
    'state', v_state,
    'academy', a.name,
    'role', i.role,
    'scoped', coalesce(cardinality(i.scopes), 0) > 0,
    'title', i.staff_title
  );
end $$;
revoke execute on function public.invite_preview(text) from public;
grant execute on function public.invite_preview(text) to anon, authenticated;
