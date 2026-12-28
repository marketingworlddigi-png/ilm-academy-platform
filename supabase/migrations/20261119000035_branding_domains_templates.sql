-- Migration 35: what makes an academy's site feel like its own.
-- Additive: new tables, new columns, new functions. Nothing is dropped and no data is changed (except two plan rows, see 1).
--
--   1. Plans: a "custom_domain" feature flag. Growth and Scale have it; Starter does not. The platform owner can change this in Admin.
--   2. Installable app: a short home-screen name per academy (the icon and colours come from the logo and brand colour already stored).
--   3. Certificates: a design per academy (layout, language, heading, up to two signers with signature images, a seal, a footer line),
--      and certificate_print(), the public read the print page uses (name, course, academy, date and the design, only for a live code).
--   4. Own web address: one hostname per academy, with the DNS record the academy must add, and the state of the check. The DNS lookup
--      and the HTTPS certificate happen outside the database, so the state is written only by the service key or a platform admin
--      (record_domain_state). resolve_domain() is what the web server asks to turn a hostname into an academy.
--   5. Syllabus templates: create_course_from_outline() makes a draft course with its modules and lessons in one step. The template
--      text lives in the app (so it is translated like the rest of the site); the database only checks and stores what it is given.
--
-- Clients only read the new tables. Writes go through the functions below.

-- ------------------------------------------------------------------ 1. plan feature flag
alter table public.academy_plans add column custom_domain boolean not null default false;
update public.academy_plans set custom_domain = true where code in ('growth', 'scale');

-- ------------------------------------------------------------------ 2. installable app
alter table public.academies add column app_short_name text check (app_short_name is null or char_length(app_short_name) between 2 and 14);

-- ------------------------------------------------------------------ 3. certificate design
create table public.certificate_designs (
  academy_id uuid primary key references public.academies (id) on delete cascade,
  layout text not null default 'classic' check (layout in ('classic', 'formal', 'minimal')),
  language text check (language is null or language in ('en-pk', 'ur-pk', 'ar')),
  heading text check (heading is null or char_length(heading) between 3 and 80),
  statement text check (statement is null or char_length(statement) between 3 and 300),
  signer_name text check (signer_name is null or char_length(signer_name) between 2 and 80),
  signer_title text check (signer_title is null or char_length(signer_title) between 2 and 80),
  signature_url text check (public.is_https_link(signature_url)),
  second_signer_name text check (second_signer_name is null or char_length(second_signer_name) between 2 and 80),
  second_signer_title text check (second_signer_title is null or char_length(second_signer_title) between 2 and 80),
  second_signature_url text check (public.is_https_link(second_signature_url)),
  seal_url text check (public.is_https_link(seal_url)),
  show_seal boolean not null default true,
  footer_note text check (footer_note is null or char_length(footer_note) between 3 and 200),
  updated_at timestamptz not null default now()
);
create trigger certificate_designs_touch before update on public.certificate_designs for each row execute function public.touch_updated_at();

alter table public.certificate_designs enable row level security;
create policy certificate_designs_read on public.certificate_designs for select to authenticated
  using (public.is_super_admin() or public.is_academy_staff(academy_id));
revoke all on public.certificate_designs from anon, authenticated;
grant select on public.certificate_designs to authenticated;

create function public.save_certificate_design(
  p_academy uuid, p_layout text, p_language text, p_heading text, p_statement text,
  p_signer_name text, p_signer_title text, p_signature_url text,
  p_second_signer_name text, p_second_signer_title text, p_second_signature_url text,
  p_seal_url text, p_show_seal boolean, p_footer_note text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_layout text := coalesce(nullif(btrim(coalesce(p_layout, '')), ''), 'classic');
  v_language text := nullif(btrim(coalesce(p_language, '')), '');
  v_heading text := nullif(btrim(coalesce(p_heading, '')), '');
  v_statement text := nullif(btrim(coalesce(p_statement, '')), '');
  v_signer text := nullif(btrim(coalesce(p_signer_name, '')), '');
  v_signer_title text := nullif(btrim(coalesce(p_signer_title, '')), '');
  v_signature text := nullif(btrim(coalesce(p_signature_url, '')), '');
  v_second text := nullif(btrim(coalesce(p_second_signer_name, '')), '');
  v_second_title text := nullif(btrim(coalesce(p_second_signer_title, '')), '');
  v_second_signature text := nullif(btrim(coalesce(p_second_signature_url, '')), '');
  v_seal text := nullif(btrim(coalesce(p_seal_url, '')), '');
  v_footer text := nullif(btrim(coalesce(p_footer_note, '')), '');
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then
    raise exception 'Only the owner or an admin can design the certificate' using errcode = '42501';
  end if;
  if v_layout not in ('classic', 'formal', 'minimal') then raise exception 'Choose one of the three layouts' using errcode = '22023'; end if;
  if v_language is not null and v_language not in ('en-pk', 'ur-pk', 'ar') then raise exception 'Choose English, Urdu or Arabic' using errcode = '22023'; end if;
  if v_heading is not null and char_length(v_heading) not between 3 and 80 then raise exception 'The heading must be 3 to 80 characters' using errcode = '22023'; end if;
  if v_statement is not null and char_length(v_statement) not between 3 and 300 then raise exception 'The wording under the name can be up to 300 characters' using errcode = '22023'; end if;
  if v_signer is not null and char_length(v_signer) not between 2 and 80 then raise exception 'The signer''s name must be 2 to 80 characters' using errcode = '22023'; end if;
  if v_signer_title is not null and char_length(v_signer_title) not between 2 and 80 then raise exception 'The signer''s title must be 2 to 80 characters' using errcode = '22023'; end if;
  if v_second is not null and char_length(v_second) not between 2 and 80 then raise exception 'The second signer''s name must be 2 to 80 characters' using errcode = '22023'; end if;
  if v_second_title is not null and char_length(v_second_title) not between 2 and 80 then raise exception 'The second signer''s title must be 2 to 80 characters' using errcode = '22023'; end if;
  if v_footer is not null and char_length(v_footer) not between 3 and 200 then raise exception 'The line at the bottom can be up to 200 characters' using errcode = '22023'; end if;
  if v_second is not null and v_signer is null then raise exception 'Add the first signer before a second one' using errcode = '22023'; end if;
  if (v_signature is not null and not public.is_https_link(v_signature)) or (v_second_signature is not null and not public.is_https_link(v_second_signature))
     or (v_seal is not null and not public.is_https_link(v_seal)) then
    raise exception 'A signature or seal image must be a secure (https) link' using errcode = '22023';
  end if;
  if not exists (select 1 from public.academies where id = p_academy and deleted_at is null) then raise exception 'Academy not found' using errcode = 'P0002'; end if;

  insert into public.certificate_designs as d (academy_id, layout, language, heading, statement, signer_name, signer_title, signature_url,
    second_signer_name, second_signer_title, second_signature_url, seal_url, show_seal, footer_note)
  values (p_academy, v_layout, v_language, v_heading, v_statement, v_signer, v_signer_title, v_signature,
    v_second, v_second_title, v_second_signature, v_seal, coalesce(p_show_seal, true), v_footer)
  on conflict (academy_id) do update set layout = excluded.layout, language = excluded.language, heading = excluded.heading,
    statement = excluded.statement, signer_name = excluded.signer_name, signer_title = excluded.signer_title, signature_url = excluded.signature_url,
    second_signer_name = excluded.second_signer_name, second_signer_title = excluded.second_signer_title, second_signature_url = excluded.second_signature_url,
    seal_url = excluded.seal_url, show_seal = excluded.show_seal, footer_note = excluded.footer_note;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'certificate_design.saved', 'academy', p_academy::text, jsonb_build_object('layout', v_layout, 'language', v_language));
end $$;

-- What the print page needs, for one live certificate: the printed facts, the academy's look and its design. Anyone holding the
-- code can read it (the code is the proof, as with verify_certificate); a revoked or unknown code returns null.
create function public.certificate_print(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'code', c.code, 'name', c.recipient_name, 'course', c.course_title, 'academy', c.academy_name, 'issued_at', c.issued_at,
    'academy_slug', a.slug, 'logo_url', a.logo_url, 'brand_color', a.brand_color, 'accent_color', a.accent_color,
    'city', a.city, 'hide_platform_brand', a.hide_platform_brand,
    'design', jsonb_build_object(
      'layout', coalesce(d.layout, 'classic'), 'language', d.language, 'heading', d.heading, 'statement', d.statement,
      'signer_name', d.signer_name, 'signer_title', d.signer_title, 'signature_url', d.signature_url,
      'second_signer_name', d.second_signer_name, 'second_signer_title', d.second_signer_title, 'second_signature_url', d.second_signature_url,
      'seal_url', d.seal_url, 'show_seal', coalesce(d.show_seal, true), 'footer_note', d.footer_note))
  from public.certificates c
  join public.academies a on a.id = c.academy_id
  left join public.certificate_designs d on d.academy_id = c.academy_id
  where c.code = upper(btrim(coalesce(p_code, ''))) and c.revoked_at is null;
$$;

-- ------------------------------------------------------------------ 4. own web address
create table public.academy_domains (
  academy_id uuid primary key references public.academies (id) on delete cascade,
  hostname text not null unique check (
    char_length(hostname) <= 253
    and hostname ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,23}[a-z0-9]$'),
  verify_token text not null check (verify_token ~ '^ilm-verify-[0-9a-f]{32}$'),
  status text not null default 'pending' check (status in ('pending', 'verified', 'active', 'failed')),
  last_error text check (last_error is null or char_length(last_error) <= 300),
  checked_at timestamptz,
  verified_at timestamptz,
  activated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger academy_domains_touch before update on public.academy_domains for each row execute function public.touch_updated_at();

alter table public.academy_domains enable row level security;
create policy academy_domains_read on public.academy_domains for select to authenticated
  using (public.is_super_admin() or public.is_academy_staff(academy_id));
revoke all on public.academy_domains from anon, authenticated;
grant select on public.academy_domains to authenticated;

-- Connect (or change) the academy's own address. Returns what to add in DNS. Asking again for the same address changes nothing.
create function public.set_custom_domain(p_academy uuid, p_hostname text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_host text := lower(btrim(coalesce(p_hostname, '')));
  v_status public.academy_status; v_allowed boolean; v_row public.academy_domains%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then
    raise exception 'Only the owner or an admin can change the web address' using errcode = '42501';
  end if;
  v_host := regexp_replace(v_host, '\.$', '');
  if v_host !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,23}[a-z0-9]$' or char_length(v_host) > 253 then
    raise exception 'Enter only the address, for example learn.youracademy.com (no https:// and no slash)' using errcode = '22023';
  end if;
  select a.status into v_status from public.academies a where a.id = p_academy and a.deleted_at is null;
  if not found then raise exception 'Academy not found' using errcode = 'P0002'; end if;
  if v_status <> 'active' and not public.is_super_admin() then
    raise exception 'Your own web address can be connected once your academy is approved' using errcode = '55000';
  end if;
  if not public.is_super_admin() then
    select p.custom_domain into v_allowed from public.academy_subscriptions s join public.academy_plans p on p.id = s.plan_id where s.academy_id = p_academy;
    if not coalesce(v_allowed, false) then raise exception 'Your plan does not include your own web address. Upgrade your plan to use it.' using errcode = '53400'; end if;
  end if;
  if exists (select 1 from public.academy_domains d where d.hostname = v_host and d.academy_id <> p_academy) then
    raise exception 'That address is already connected to another academy' using errcode = '23505';
  end if;

  select * into v_row from public.academy_domains d where d.academy_id = p_academy;
  if not found or v_row.hostname <> v_host then
    insert into public.academy_domains as d (academy_id, hostname, verify_token)
    values (p_academy, v_host, 'ilm-verify-' || replace(gen_random_uuid()::text, '-', ''))
    on conflict (academy_id) do update set hostname = excluded.hostname, verify_token = excluded.verify_token, status = 'pending', last_error = null,
      checked_at = null, verified_at = null, activated_at = null
    returning * into v_row;
    insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
    values (auth.uid(), p_academy, 'domain.set', 'academy', p_academy::text, jsonb_build_object('hostname', v_host));
  end if;
  return jsonb_build_object('hostname', v_row.hostname, 'status', v_row.status, 'verify_token', v_row.verify_token,
    'txt_name', '_ilm-verify.' || v_row.hostname, 'txt_value', v_row.verify_token);
end $$;

create function public.remove_custom_domain(p_academy uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_host text;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then
    raise exception 'Only the owner or an admin can change the web address' using errcode = '42501';
  end if;
  delete from public.academy_domains d where d.academy_id = p_academy returning d.hostname into v_host;
  if v_host is not null then
    insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
    values (auth.uid(), p_academy, 'domain.removed', 'academy', p_academy::text, jsonb_build_object('hostname', v_host));
  end if;
end $$;

-- Written after the DNS check and the HTTPS certificate, by the service key (or a platform administrator doing it by hand).
create function public.record_domain_state(p_academy uuid, p_status text, p_error text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not public.is_super_admin() then raise exception 'Only the platform can change the state of a web address' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('pending', 'verified', 'active', 'failed') then raise exception 'Unknown state' using errcode = '22023'; end if;
  update public.academy_domains d set status = p_status, last_error = nullif(left(btrim(coalesce(p_error, '')), 300), ''), checked_at = now(),
    verified_at = case when p_status in ('verified', 'active') then coalesce(d.verified_at, now()) else null end,
    activated_at = case when p_status = 'active' then coalesce(d.activated_at, now()) else null end
  where d.academy_id = p_academy;
  if not found then raise exception 'This academy has no web address connected' using errcode = 'P0002'; end if;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'domain.' || p_status, 'academy', p_academy::text, '{}'::jsonb);
end $$;

-- hostname -> academy slug, only for an address that is live and an academy that is open. Asked on every request, so it is cheap.
create function public.resolve_domain(p_hostname text) returns text
language sql stable security definer set search_path = '' as $$
  select a.slug from public.academy_domains d join public.academies a on a.id = d.academy_id
  where d.hostname = lower(btrim(coalesce(p_hostname, ''))) and d.status = 'active' and a.status = 'active' and a.deleted_at is null;
$$;

-- slug -> the academy's live own address, if it has one (for links and the canonical address).
create function public.academy_domain(p_slug text) returns text
language sql stable security definer set search_path = '' as $$
  select d.hostname from public.academy_domains d join public.academies a on a.id = d.academy_id
  where a.slug = lower(btrim(coalesce(p_slug, ''))) and d.status = 'active' and a.status = 'active' and a.deleted_at is null;
$$;

-- ------------------------------------------------------------------ 5. syllabus templates
-- p_outline: [{"title": "Module", "lessons": ["Lesson", ...]}, ...]
create function public.create_course_from_outline(p_academy uuid, p_title text, p_slug text, p_summary text, p_outline jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_title text := btrim(coalesce(p_title, ''));
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_summary text := nullif(btrim(coalesce(p_summary, '')), '');
  v_course uuid; v_module uuid; m jsonb; l jsonb; v_mi integer := 0; v_li integer; v_lessons integer := 0;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not (public.is_super_admin() or public.is_academy_staff(p_academy)) then
    raise exception 'Only the owner or an admin can create a course' using errcode = '42501';
  end if;
  if not exists (select 1 from public.academies a where a.id = p_academy and a.deleted_at is null) then raise exception 'Academy not found' using errcode = 'P0002'; end if;
  if char_length(v_title) not between 3 and 160 then raise exception 'The course title must be 3 to 160 characters' using errcode = '22023'; end if;
  if v_slug !~ '^[a-z0-9]([a-z0-9-]{1,58})[a-z0-9]$' then raise exception 'The web address can use lowercase letters, numbers and hyphens (3 to 60 characters)' using errcode = '22023'; end if;
  if v_summary is not null and char_length(v_summary) > 300 then raise exception 'The summary can be up to 300 characters' using errcode = '22023'; end if;
  if p_outline is null or jsonb_typeof(p_outline) <> 'array' or jsonb_array_length(p_outline) not between 1 and 40 then
    raise exception 'A template needs between 1 and 40 modules' using errcode = '22023';
  end if;
  -- Check the whole outline before writing anything.
  for m in select * from jsonb_array_elements(p_outline) loop
    if jsonb_typeof(m) <> 'object' or jsonb_typeof(m -> 'title') <> 'string' or char_length(btrim(m ->> 'title')) not between 2 and 160 then
      raise exception 'Every module needs a title of 2 to 160 characters' using errcode = '22023';
    end if;
    if jsonb_typeof(m -> 'lessons') <> 'array' or jsonb_array_length(m -> 'lessons') not between 1 and 60 then
      raise exception 'Every module needs between 1 and 60 lessons' using errcode = '22023';
    end if;
    for l in select * from jsonb_array_elements(m -> 'lessons') loop
      if jsonb_typeof(l) <> 'string' or char_length(btrim(l #>> '{}')) not between 2 and 160 then
        raise exception 'Every lesson needs a title of 2 to 160 characters' using errcode = '22023';
      end if;
      v_lessons := v_lessons + 1;
    end loop;
  end loop;
  if v_lessons > 400 then raise exception 'A template can have up to 400 lessons' using errcode = '22023'; end if;

  begin
    insert into public.courses (academy_id, slug, title, summary, created_by) values (p_academy, v_slug, v_title, v_summary, auth.uid()) returning id into v_course;
  exception when unique_violation then
    raise exception 'You already have a course with that web address' using errcode = '23505';
  end;
  for m in select * from jsonb_array_elements(p_outline) loop
    insert into public.course_modules (course_id, title, position) values (v_course, btrim(m ->> 'title'), v_mi) returning id into v_module;
    v_li := 0;
    for l in select * from jsonb_array_elements(m -> 'lessons') loop
      insert into public.lessons (course_id, module_id, title, position) values (v_course, v_module, btrim(l #>> '{}'), v_li);
      v_li := v_li + 1;
    end loop;
    v_mi := v_mi + 1;
  end loop;
  insert into public.audit_logs (actor_id, academy_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_academy, 'course.from_template', 'course', v_course::text, jsonb_build_object('modules', v_mi, 'lessons', v_lessons));
  return v_course;
end $$;

-- ------------------------------------------------------------------ privileges
revoke execute on function
  public.save_certificate_design(uuid, text, text, text, text, text, text, text, text, text, text, text, boolean, text),
  public.certificate_print(text), public.set_custom_domain(uuid, text), public.remove_custom_domain(uuid), public.record_domain_state(uuid, text, text),
  public.resolve_domain(text), public.academy_domain(text), public.create_course_from_outline(uuid, text, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function
  public.save_certificate_design(uuid, text, text, text, text, text, text, text, text, text, text, text, boolean, text),
  public.set_custom_domain(uuid, text), public.remove_custom_domain(uuid), public.record_domain_state(uuid, text, text),
  public.create_course_from_outline(uuid, text, text, text, jsonb)
  to authenticated;
grant execute on function public.certificate_print(text), public.resolve_domain(text), public.academy_domain(text) to anon, authenticated;
grant execute on function public.record_domain_state(uuid, text, text), public.resolve_domain(text), public.academy_domain(text), public.certificate_print(text) to service_role;
