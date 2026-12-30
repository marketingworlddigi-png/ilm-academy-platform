import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import type { Locale } from "@/lib/i18n/config";
import { houseSharePaths } from "./site-courses";
import { requireStaffUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { absoluteUrl } from "@/lib/site";
import { isMissingMigration } from "./errors";
import { cleanProfile, type AcademyProfile } from "./profile-options";
import type {
  AcademyOverview, ActivityRow, AdmissionRow, AnnouncementRow, Billing, CourseStat, InviteRow, InvoiceRow, PaymentMethod, PlanRow, PlatformAcademy,
  PlatformHouse, PlatformOverview, StudentRow, TeamRow,
} from "./types";

// Everything a dashboard page reads goes through here. Functions are wrapped in React's cache(), so the layout and the page that
// both ask for the same thing in one request cost one database call. When migration 25 has not been run, reads return null and the
// pages show a "needs a database update" notice instead of failing.

const BASE = "id, slug, name, description, status, status_note, created_at, owner_id";
const BRAND = "tagline, welcome_message, logo_url, cover_url, brand_color, accent_color, contact_email, contact_whatsapp, website_url, facebook_url, youtube_url, instagram_url, city, country, admissions_open, hide_platform_brand";
/** What the academy said about itself at registration (migration 28). */
export const PROFILE = "academy_type, subjects, board, audience, teaching_modes, languages, established_year, student_range, teacher_range, owner_role, referral_source, terms_accepted_at";

export type AcademyRow = {
  id: string; slug: string; name: string; description: string | null; status: "pending" | "needs_info" | "active" | "rejected" | "suspended";
  status_note: string | null; created_at: string; owner_id: string;
  tagline: string | null; welcome_message: string | null; logo_url: string | null; cover_url: string | null;
  brand_color: string | null; accent_color: string | null; contact_email: string | null; contact_whatsapp: string | null;
  website_url: string | null; facebook_url: string | null; youtube_url: string | null; instagram_url: string | null;
  city: string | null; country: string | null; admissions_open: boolean; hide_platform_brand: boolean;
  terms_accepted_at: string | null;
} & AcademyProfile;

const NO_BRAND = {
  tagline: null, welcome_message: null, logo_url: null, cover_url: null, brand_color: null, accent_color: null, contact_email: null,
  contact_whatsapp: null, website_url: null, facebook_url: null, youtube_url: null, instagram_url: null, city: null, country: null,
  admissions_open: true, hide_platform_brand: false,
} as const;

/** The areas a limited helper can be given (migration 31). A full administrator or the owner holds all of them. */
export const SCOPES = ["students", "admissions", "classes", "fees", "announcements"] as const;
export type Scope = (typeof SCOPES)[number];
export type Access = { full: boolean; scopes: Scope[]; title: string | null };

/** True when this access may use an area. */
export const can = (access: Access, scope: Scope): boolean => access.full || access.scopes.includes(scope);

/**
 * The signed-in owner or administrator of an academy (full or limited helper), or a 404. Teachers and students never reach the dashboard.
 * `migrated` is false when the database does not have migration 25 yet; `profiled` is false when it does not have migration 28
 * (the registration answers), in which case the academy's profile reads as empty and the settings page cannot save one.
 * `access` says what this person may use: before migration 31 every administrator is full.
 */
export const requireAcademyAccess = cache(async (locale: Locale, slug: string) => {
  const { supabase, user } = await requireStaffUser(locale);
  let migrated = true;
  let profiled = true;
  // The column list is chosen at run time, so the client cannot type the row: read it loosely and shape it below.
  type Loose = { data: Record<string, unknown> | null; error: { code?: string; message?: string } | null };
  const read = (cols: string) => supabase.from("academies").select(cols).eq("slug", slug).is("deleted_at", null).maybeSingle() as unknown as PromiseLike<Loose>;
  let { data: found, error } = await read(`${BASE}, ${BRAND}, ${PROFILE}`);
  if (error && isMissingMigration(error)) {
    profiled = false;
    ({ data: found, error } = await read(`${BASE}, ${BRAND}`));
    if (error && isMissingMigration(error)) {
      migrated = false;
      ({ data: found } = await read(BASE));
      if (found) found = { ...NO_BRAND, ...found };
    }
  }
  if (!found) notFound();
  // Lists come back as null when empty and values may predate the current options: read them into the clean shape the pages expect.
  const academy = { terms_accepted_at: null, ...found, ...cleanProfile(found) } as unknown as AcademyRow;
  // RLS also lets students see an active academy's row, so the role is checked explicitly.
  const { data: mine } = await supabase.from("memberships").select("role").eq("academy_id", academy.id).eq("user_id", user.id)
    .eq("status", "active").in("role", ["academy_owner", "academy_admin"]);
  if (!mine?.length) notFound();
  const isOwner = mine.some((m) => m.role === "academy_owner");
  let access: Access = { full: true, scopes: [...SCOPES], title: null };
  if (!isOwner) {
    const { data: a, error: accessError } = await supabase.rpc("my_academy_access", { p_academy: academy.id });
    // Without migration 31 the function does not exist and every administrator is a full one, as before.
    if (!accessError && a) {
      const raw = a as { full: boolean; scopes: string[] | null; title: string | null };
      access = { full: raw.full, scopes: raw.full ? [...SCOPES] : (raw.scopes ?? []).filter((x): x is Scope => (SCOPES as readonly string[]).includes(x)), title: raw.title };
    }
  } else {
    const { data: a } = await supabase.rpc("my_academy_access", { p_academy: academy.id });
    if (a) access = { ...access, title: (a as { title: string | null }).title };
  }
  return { supabase, user, academy, isOwner, access, migrated, profiled };
});

/** For pages only a full administrator or the owner may open (billing, branding, courses, settings): a limited helper gets a 404. */
export const requireAcademy = cache(async (locale: Locale, slug: string) => {
  const ctx = await requireAcademyAccess(locale, slug);
  if (!ctx.access.full) notFound();
  return ctx;
});

/** For the pages a limited helper may use: the owner, a full administrator, or a helper holding that scope. Anyone else gets a 404. */
export const requireScope = cache(async (locale: Locale, slug: string, scope: Scope) => {
  const ctx = await requireAcademyAccess(locale, slug);
  if (!can(ctx.access, scope)) notFound();
  return ctx;
});

export async function call<T>(fn: string, args: Record<string, unknown>): Promise<T | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    if (!isMissingMigration(error)) console.error(`rpc ${fn} failed`, error.code, error.message);
    return null;
  }
  return (data ?? null) as T | null;
}

export const getOverview = cache((academyId: string) => call<AcademyOverview>("academy_overview", { p_academy: academyId }));
export const getBilling = cache((academyId: string) => call<Billing>("academy_billing", { p_academy: academyId }));
export const getCourseStats = cache((academyId: string) => call<CourseStat[]>("academy_course_stats", { p_academy: academyId }));
/**
 * The academy's students. Someone added on a family's shared email address has a managed record with a placeholder login address, so the
 * list swaps in the family's real address and marks the relation. Before the family-learners update the second call returns nothing and the
 * list is exactly what the database gave.
 */
export const getStudents = cache(async (academyId: string): Promise<StudentRow[] | null> => {
  const rows = await call<StudentRow[]>("academy_students", { p_academy: academyId });
  if (!rows) return rows;
  const family = await call<{ learner_id: string; owner_email: string; relation: string }[]>("academy_family_learners", { p_academy: academyId });
  if (!family?.length) return rows;
  const byId = new Map(family.map((f) => [f.learner_id, f]));
  return rows.map((s) => {
    const f = byId.get(s.user_id);
    return f ? { ...s, email: f.owner_email, family: { relation: f.relation } } : s;
  });
});
export const getActivity = cache((academyId: string | null, limit: number = 40) => call<ActivityRow[]>("academy_activity", { p_academy: academyId, p_limit: limit }));

/** The academy's courses for pickers (a batch's course, an announcement's audience). Helpers see published courses; teachers and admins see drafts too. */
export const getCourseOptions = cache(async (academyId: string): Promise<{ id: string; title: string; slug: string; status: string }[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("courses").select("id, title, slug, status").eq("academy_id", academyId).is("deleted_at", null).neq("status", "archived").order("title");
  return (data ?? []) as { id: string; title: string; slug: string; status: string }[];
});

export const getTeam = cache((academyId: string) => call<TeamRow[]>("academy_team", { p_academy: academyId }));

// The platform's own view. These functions refuse anyone who is not a platform administrator, so a failed call reads as "no data".
export const getPlatformOverview = cache(() => call<PlatformOverview>("platform_overview", {}));

/** The academy slug the owner's own academy is known by until migration 49 marks it in the database (the same server setting the booking forms use). */
const houseSlug = () => process.env.HOUSE_ACADEMY_SLUG?.trim() || null;

/** True for the owner's own academy: it has no plan or billing, so its dashboard leaves those pages out. */
export const isHouseAcademy = (slug: string): boolean => !!houseSlug() && slug === houseSlug();

/**
 * Every academy with its numbers. Before migration 49 the rows have no is_house column, so the owner's own academy is found by
 * its slug instead and the page still keeps it out of the partner lists.
 */
export const getPlatformAcademies = cache(async (): Promise<PlatformAcademy[] | null> => {
  const rows = await call<(Omit<PlatformAcademy, "is_house"> & { is_house?: boolean })[]>("platform_academies", {});
  if (!rows) return null;
  const slug = houseSlug();
  return rows.map((r) => ({ ...r, is_house: r.is_house ?? (!!slug && r.slug === slug) }));
});

/**
 * Whether migration 49 has been run. The rows of platform_academies() carry is_house once it has; with no academies at all there is
 * nothing to look at, so a missing function is the only thing that counts as "not yet".
 */
export const houseReady = cache(async (): Promise<boolean> => {
  const supabase = await createClient();
  const { error } = await supabase.rpc("platform_house", {});
  return !error || !isMissingMigration(error);
});

/** The owner's own academy for the Overview panel: from platform_house() once migration 49 is in, otherwise read off the academy list. */
export const getPlatformHouse = cache(async (): Promise<PlatformHouse | null> => {
  if (await houseReady()) return call<PlatformHouse>("platform_house", {});
  const rows = await getPlatformAcademies();
  const h = rows?.find((r) => r.is_house);
  if (!h) return null;
  return { id: h.id, slug: h.slug, name: h.name, status: h.status, students: h.students, teachers: h.teachers, courses_published: h.courses_published, enrollments: h.enrollments, requests_new: h.admissions_new };
});

/**
 * Every academy for the platform admin. Normally the rich list from platform_academies(); on a database that has not had migration 25
 * it falls back to the academies table alone, so an administrator can still review registrations (`full` is false and the counts are zero).
 */
export const getAcademiesForAdmin = cache(async (): Promise<{ rows: PlatformAcademy[]; full: boolean }> => {
  const rich = await getPlatformAcademies();
  if (rich) return { rows: rich, full: true };
  const supabase = await createClient();
  const { data } = await supabase.from("academies").select("id, slug, name, status, created_at, owner_id").is("deleted_at", null).order("created_at", { ascending: false }).limit(500);
  const ids = [...new Set((data ?? []).map((a) => a.owner_id))];
  const { data: owners } = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const name = new Map((owners ?? []).map((o) => [o.id, o.full_name as string | null]));
  const rows = (data ?? []).map((a): PlatformAcademy => ({
    id: a.id, slug: a.slug, name: a.name, status: a.status, created_at: a.created_at, owner_name: name.get(a.owner_id) ?? null, owner_email: null,
    city: null, country: null, plan_code: null, plan_name: null, plan_price_paisa: null, billing_state: null, trial_ends_at: null, paid_through: null,
    students: 0, teachers: 0, courses_published: 0, courses_total: 0, enrollments: 0, admissions_new: 0, last_active: null,
    is_house: !!houseSlug() && a.slug === houseSlug(),
  }));
  return { rows, full: false };
});

/** Every plan including retired ones: row-level security shows inactive plans to platform administrators only. */
export const getAllPlans = cache(async (): Promise<PlanRow[]> => {
  const supabase = await createClient();
  const cols = "id, code, name, description, price_paisa, max_courses, max_teachers, max_students, white_label, trial_days, is_default, is_active, sort_order";
  // custom_domain arrives with migration 35, parent_view with 39 and storage_mb with 45; a database that has not had them yet answers with an error,
  // so ask again with less.
  for (const extra of [", custom_domain, parent_view, storage_mb", ", custom_domain, parent_view", ", custom_domain"]) {
    const res = await supabase.from("academy_plans").select(`${cols}${extra}`).order("sort_order").order("price_paisa");
    if (!res.error) return (res.data ?? []) as unknown as PlanRow[];
  }
  const { data } = await supabase.from("academy_plans").select(cols).order("sort_order").order("price_paisa");
  return (data ?? []) as PlanRow[];
});

export type PlatformInvoice = InvoiceRow & { academy: { name: string; slug: string } | null };

const INVOICE_COLS = "id, code, academy_id, plan_name, amount_paisa, period_start, period_end, status, method_code, reference, payer_note, review_note, created_at, paid_at, submitted_at";

/** Invoices across every academy (or one), newest first, each with the academy's name. */
export const getPlatformInvoices = cache(async (academyId: string | null = null, limit: number = 200): Promise<PlatformInvoice[]> => {
  const supabase = await createClient();
  let q = supabase.from("academy_invoices").select(`${INVOICE_COLS}, academies(name, slug)`).order("created_at", { ascending: false }).limit(limit);
  if (academyId) q = q.eq("academy_id", academyId);
  const { data, error } = await q;
  if (error) {
    if (!isMissingMigration(error)) console.error("invoices read failed", error.code, error.message);
    return [];
  }
  return ((data ?? []) as unknown as (InvoiceRow & { academies: unknown })[]).map(({ academies, ...r }) => ({ ...r, academy: ([academies].flat()[0] ?? null) as PlatformInvoice["academy"] }));
});

const ADMISSION_COLS = "id, academy_id, course_id, user_id, full_name, phone, message, status, staff_note, created_at, decided_at";

/** Applications to an academy, newest first. The guided answers (migration 26) are read when the column exists. */
export const getAdmissions = cache(async (academyId: string): Promise<AdmissionRow[] | null> => {
  const supabase = await createClient();
  const q = (cols: string) => supabase.from("admissions").select(`${cols}, courses(title, slug)` as string).eq("academy_id", academyId).order("created_at", { ascending: false }).limit(300);
  let { data, error } = await q(`${ADMISSION_COLS}, details, whatsapp_verified`);
  if (error && isMissingMigration(error)) ({ data, error } = await q(ADMISSION_COLS));
  if (error) {
    if (!isMissingMigration(error)) console.error("admissions read failed", error.code, error.message);
    return null;
  }
  return ((data ?? []) as unknown as Record<string, unknown>[]).map((r) => ({ details: {}, whatsapp_verified: false, ...r, courses: [r.courses].flat()[0] ?? null })) as unknown as AdmissionRow[];
});

export type AcademyReview = {
  description: string | null; status_note: string | null; owner_id: string | null;
  profile: AcademyProfile; terms_accepted_at: string | null;
  contact_email: string | null; contact_whatsapp: string | null; links: Array<[label: string, url: string]>;
  /** The owner's own number: private, shown to the platform reviewer only. */
  owner_phone: string | null;
  /** False when migration 28 has not been run, so the answers could not be read at all. */
  profiled: boolean;
};

/**
 * What a platform reviewer needs to judge an academy: the registration answers, the contact details it chose to publish, and the
 * owner's private WhatsApp number. Reads degrade one migration at a time (28, then 25) and never fail the page.
 */
export const getAcademyReview = cache(async (academyId: string): Promise<AcademyReview> => {
  const supabase = await createClient();
  const read = (cols: string) => supabase.from("academies").select(cols).eq("id", academyId).maybeSingle();
  let profiled = true;
  let { data, error } = await read(`description, status_note, owner_id, contact_email, contact_whatsapp, website_url, facebook_url, youtube_url, instagram_url, ${PROFILE}`);
  if (error && isMissingMigration(error)) {
    profiled = false;
    ({ data, error } = await read("description, status_note, owner_id, contact_email, contact_whatsapp, website_url, facebook_url, youtube_url, instagram_url"));
    if (error && isMissingMigration(error)) ({ data } = await read("description, status_note, owner_id"));
  }
  const row = (data ?? {}) as unknown as Record<string, string | null>;
  const ownerId = row.owner_id ?? null;
  // The owner's private number lives on their own membership (set_owner_phone, migration 28); a platform administrator may read it.
  const { data: owner } = ownerId
    ? await supabase.from("memberships").select("phone").eq("academy_id", academyId).eq("user_id", ownerId).eq("role", "academy_owner").maybeSingle()
    : { data: null };
  const links: AcademyReview["links"] = [["Website", row.website_url], ["Facebook", row.facebook_url], ["YouTube", row.youtube_url], ["Instagram", row.instagram_url]]
    .filter((l): l is [string, string] => !!l[1]);
  return {
    description: row.description ?? null, status_note: row.status_note ?? null, owner_id: ownerId,
    profile: cleanProfile(row), terms_accepted_at: row.terms_accepted_at ?? null,
    contact_email: row.contact_email ?? null, contact_whatsapp: row.contact_whatsapp ?? null, links,
    owner_phone: (owner?.phone as string | null | undefined) ?? null, profiled,
  };
});

export const getInvites = cache(async (academyId: string): Promise<InviteRow[]> => {
  const supabase = await createClient();
  const open = (cols: string) => supabase.from("academy_invites").select(cols)
    .eq("academy_id", academyId).eq("status", "pending").gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false });
  // Migration 65 records when the team email was sent, migration 63 marks a place held by the "Add them now" form and migration 36 adds what a helper may do; before them the extra
  // columns do not exist, so ask again for fewer, newest first.
  const emailed = await open("id, email, role, status, expires_at, created_at, scopes, staff_title, direct, emailed_at");
  if (!emailed.error) return (emailed.data ?? []) as unknown as InviteRow[];
  const newest = await open("id, email, role, status, expires_at, created_at, scopes, staff_title, direct");
  if (!newest.error) return (newest.data ?? []) as unknown as InviteRow[];
  const first = await open("id, email, role, status, expires_at, created_at, scopes, staff_title");
  if (!first.error) return (first.data ?? []) as unknown as InviteRow[];
  const { data } = await open("id, email, role, status, expires_at, created_at");
  return (data ?? []) as unknown as InviteRow[];
});

export const getAnnouncements = cache(async (academyId: string): Promise<AnnouncementRow[] | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("academy_announcements").select("id, title, body, pinned, course_id, created_at, courses(title)")
    .eq("academy_id", academyId).order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(100);
  if (error) {
    if (!isMissingMigration(error)) console.error("announcements read failed", error.code, error.message);
    return null;
  }
  return (data ?? []).map((r) => ({ ...r, courses: [r.courses].flat()[0] ?? null })) as unknown as AnnouncementRow[];
});

export const getInvoices = cache(async (academyId: string): Promise<InvoiceRow[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("academy_invoices")
    .select("id, code, academy_id, plan_name, amount_paisa, period_start, period_end, status, method_code, reference, payer_note, review_note, created_at, paid_at, submitted_at")
    .eq("academy_id", academyId).order("created_at", { ascending: false }).limit(24);
  return (data ?? []) as InvoiceRow[];
});

export const getPlans = cache(async (): Promise<PlanRow[]> => {
  const supabase = await createClient();
  const cols = "id, code, name, description, price_paisa, max_courses, max_teachers, max_students, white_label, trial_days, is_default, is_active, sort_order";
  // storage_mb arrives with migration 45; before it, ask again without it.
  const withStorage = await supabase.from("academy_plans").select(`${cols}, storage_mb`).eq("is_active", true).order("sort_order");
  if (!withStorage.error) return (withStorage.data ?? []) as PlanRow[];
  const { data } = await supabase.from("academy_plans").select(cols).eq("is_active", true).order("sort_order");
  return (data ?? []) as PlanRow[];
});

/** Where the platform asks academies to send their monthly fee. */
export const getPaymentMethods = cache(async (): Promise<PaymentMethod[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("payment_methods").select("code, label, account_title, account_number, instructions").eq("is_active", true).order("sort_order");
  return (data ?? []) as PaymentMethod[];
});

/** The public address of an academy's page, for sharing. NEXT_PUBLIC_SITE_URL is the real domain in production. */
export function academyUrl(slug: string, locale: Locale = "en-pk"): string {
  const own = houseSharePaths(locale, isHouseAcademy(slug));
  return own ? absoluteUrl(own.page) : absoluteUrl(`/${locale}/a/${slug}`);
}
