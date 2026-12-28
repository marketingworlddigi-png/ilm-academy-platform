import { createPublicClient } from "@/lib/supabase/public";

/** A course a visitor can be placed in from the quick admission form. */
export type QuickCourse = {
  id: string; slug: string; title: string; mode: "open" | "admission";
  fee_paisa: number; fee_period: "one_time" | "monthly";
  academy: { slug: string; name: string };
};

type Raw = {
  id: string; slug: string; title: string; enrollment_mode?: "open" | "admission" | null; fee_paisa?: number | null; fee_period?: "one_time" | "monthly" | null;
  academies: { slug: string; name: string; admissions_open?: boolean | null } | { slug: string; name: string; admissions_open?: boolean | null }[];
};

/**
 * Every published course of an active academy (the database's own rules decide what an anonymous visitor may read). Terms and the
 * "taking applications" switch arrive with migration 25, so the query is repeated with fewer columns on a database that is behind:
 * every course then reads as open and free, as it always did. A course the academy admits by hand is left out while that academy is
 * not taking applications; an open course can always be joined.
 */
export async function listQuickCourses(): Promise<QuickCourse[]> {
  const db = createPublicClient();
  const run = (cols: string) => db.from("courses").select(cols).eq("status", "published").is("deleted_at", null)
    .order("published_at", { ascending: false }).limit(200);
  let res = await run("id, slug, title, enrollment_mode, fee_paisa, fee_period, academies!inner(slug, name, admissions_open)");
  if (res.error) res = await run("id, slug, title, enrollment_mode, fee_paisa, fee_period, academies!inner(slug, name)");
  if (res.error) res = await run("id, slug, title, academies!inner(slug, name)");
  const rows = (res.data ?? []) as unknown as Raw[];
  return rows.flatMap((c): QuickCourse[] => {
    const academy = [c.academies].flat()[0];
    if (!academy) return [];
    const mode = c.enrollment_mode === "admission" ? "admission" : "open";
    if (mode === "admission" && academy.admissions_open === false) return [];
    return [{ id: c.id, slug: c.slug, title: c.title, mode, fee_paisa: c.fee_paisa ?? 0, fee_period: c.fee_period ?? "one_time", academy: { slug: academy.slug, name: academy.name } }];
  });
}

/** The courses in groups by academy, in the order the academies first appear. */
export function groupByAcademy(courses: QuickCourse[]): Array<{ academy: string; courses: QuickCourse[] }> {
  const groups = new Map<string, { academy: string; courses: QuickCourse[] }>();
  for (const c of courses) {
    const g = groups.get(c.academy.slug) ?? { academy: c.academy.name, courses: [] };
    g.courses.push(c);
    groups.set(c.academy.slug, g);
  }
  return [...groups.values()];
}

/** Which course the page opens with: ?c=<id> (sent back after an error), or ?academy=<slug>&course=<slug> from a link on a course page. */
export function preselected(courses: QuickCourse[], sp: { c?: unknown; academy?: unknown; course?: unknown }): string | null {
  if (typeof sp.c === "string") return courses.find((c) => c.id === sp.c)?.id ?? null;
  if (typeof sp.academy === "string" && typeof sp.course === "string") return courses.find((c) => c.academy.slug === sp.academy && c.slug === sp.course)?.id ?? null;
  return null;
}
