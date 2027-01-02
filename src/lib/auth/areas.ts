import type { SupabaseClient } from "@supabase/supabase-js";
import { defaultLocale, href, type Locale } from "@/lib/i18n/config";
import { isAcademyMode } from "@/lib/site-mode";

// Who a signed-in person is on this site, and which front doors are theirs.
//
// One account can be a student, a teacher, the person who runs an academy, or the owner of the whole platform, and several of those at once.
// Everything that decides "where does this person belong" lives here, so the top bar, the account menu, the sign-in redirect and the
// pages that are for one kind of person all give the same answer. The functions that read the database work with the browser client and
// the server client alike (they only read the person's own rows, through row-level security). Nothing here grants access: every page
// behind these links still checks the session and the database on the server.

export type Roles = {
  /** False when the lookup failed. The other fields then hold the safe default (a student), never a guess at more access. */
  known: boolean;
  /** The owner of the platform (a super admin). Opens the admin console. */
  platformOwner: boolean;
  /** The academies this person runs, as owner or administrator. */
  runs: { slug: string; name: string }[];
  /** An active instructor of at least one academy. */
  teaches: boolean;
  /** An active student of an academy, or enrolled in a course. */
  learns: boolean;
};

export const NO_ROLES: Roles = { known: false, platformOwner: false, runs: [], teaches: false, learns: false };

export type AreaKey = "admin" | "dashboard" | "teacher" | "student" | "any";
export type Area = {
  key: AreaKey;
  /** The words on the top-bar button. */
  label: string;
  /** The words on the row in the account menu. */
  menu: string;
  href: string;
};

type Row = { role: string; academies: unknown };

/** Reads the person's roles. Never throws: a failed lookup gives `known: false`, so signing in and page loads never break because of it. */
export async function loadRoles(supabase: SupabaseClient, userId: string): Promise<Roles> {
  try {
    const [owner, members, enrolled] = await Promise.all([
      supabase.rpc("is_super_admin"),
      supabase.from("memberships").select("role, academies(slug, name, deleted_at)").eq("user_id", userId).eq("status", "active"),
      supabase.from("enrollments").select("course_id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "active"),
    ]);
    if (members.error || owner.error) return NO_ROLES;

    const runs: Roles["runs"] = [];
    let teaches = false;
    let learns = (enrolled.count ?? 0) > 0;
    for (const m of (members.data ?? []) as Row[]) {
      const a = [m.academies].flat()[0] as { slug?: string; name?: string; deleted_at?: string | null } | null | undefined;
      // An academy that has been deleted gives nobody a place in it: a teacher or student there is not a teacher or student any more.
      if (m.role === "instructor") { if (!a?.deleted_at) teaches = true; }
      else if (m.role === "student") { if (!a?.deleted_at) learns = true; }
      else if ((m.role === "academy_owner" || m.role === "academy_admin") && a?.slug && !a.deleted_at && !runs.some((r) => r.slug === a.slug)) {
        runs.push({ slug: String(a.slug), name: String(a.name ?? a.slug) });
      }
    }
    runs.sort((x, y) => x.name.localeCompare(y.name));
    return { known: true, platformOwner: owner.data === true, runs, teaches, learns };
  } catch {
    return NO_ROLES;
  }
}

/**
 * The front doors that belong to this person, most important first. A person who is none of the others is a student (a new account
 * has no membership yet), so the list is never empty. When the lookup failed, one neutral door is offered: the sign-in page sends a
 * signed-in person to the right place.
 */
export function areasFor(roles: Roles, locale: Locale = defaultLocale): Area[] {
  if (!roles.known) return [{ key: "any", label: "My area", menu: "My area", href: href(locale, "/login") }];
  const out: Area[] = [];
  if (roles.platformOwner) out.push({ key: "admin", label: "Admin area", menu: "Admin area", href: href(locale, "/admin") });
  if (roles.runs.length > 0) {
    out.push({ key: "dashboard", label: "Academy dashboard", menu: "Academy dashboard", href: href(locale, roles.runs.length === 1 ? `/academy/${roles.runs[0].slug}` : "/academy") });
  }
  if (roles.teaches) out.push({ key: "teacher", label: "Teacher area", menu: "My classes", href: href(locale, "/my-classes") });
  if (roles.learns || out.length === 0) out.push({ key: "student", label: "Student area", menu: "My learning", href: href(locale, "/learn") });
  return out;
}

/**
 * The doors for the thin bar at the top of every page. It is the same list as `areasFor` except for one thing: the owner of the platform
 * and anyone who runs an academy see only their staff doors there, so the bar is not crowded with a Student area they never opened.
 * If such a person also studies, "My learning" is still in the account menu (which uses `areasFor`), so nobody is locked out of their own
 * classes. A student or a teacher sees exactly what `areasFor` gives them.
 */
export function barAreasFor(roles: Roles, locale: Locale = defaultLocale): Area[] {
  const all = areasFor(roles, locale);
  const runsThings = roles.known && (roles.platformOwner || roles.runs.length > 0);
  return runsThings ? all.filter((a) => a.key !== "student") : all;
}

/**
 * Where a person lands after signing in when no page asked for them: the first of their doors. A student goes to My learning on the
 * academy's site; the platform keeps its account page as the students' home.
 */
export function landingFor(roles: Roles, locale: Locale = defaultLocale): string {
  const first = areasFor(roles, locale).find((a) => a.key !== "any" && a.key !== "student");
  if (first) return first.href;
  return isAcademyMode() ? href(locale, "/learn") : href(locale, "/account");
}

/** Where the owner or an administrator goes after the staff sign-in, or null when this person is not staff. */
export function staffLandingFor(roles: Roles, locale: Locale = defaultLocale): string | null {
  const first = areasFor(roles, locale).find((a) => a.key === "admin" || a.key === "dashboard");
  return first?.href ?? null;
}

/**
 * Where someone who opened the students' page belongs, or null when that page is theirs. A person who is a teacher or runs an academy
 * and has no classes or courses of their own as a student is sent to their own door instead of an empty "Continue learning" screen.
 * A failed lookup never redirects.
 */
export function elsewhereFor(roles: Roles, locale: Locale = defaultLocale): string | null {
  if (!roles.known || roles.learns) return null;
  const first = areasFor(roles, locale).find((a) => a.key !== "student" && a.key !== "any");
  return first?.href ?? null;
}

/**
 * True for someone who only teaches or runs the academy (or the platform) and is not also a student. The students' account page, with
 * its plan, courses, lessons and study background, has nothing for them, so it shows them a staff account page instead. A failed lookup
 * is never staff-only, so the page stays the safe student one.
 */
export function isStaffOnly(roles: Roles): boolean {
  return roles.known && !roles.learns && (roles.platformOwner || roles.teaches || roles.runs.length > 0);
}
