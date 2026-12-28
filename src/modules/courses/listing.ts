export type ListedCourse = {
  id: string; slug: string; title: string; summary: string | null; fee_paisa?: number | null;
  academy: { slug: string; name: string };
};

type RawRow = Omit<ListedCourse, "academy"> & { academies: { slug: string; name: string } | { slug: string; name: string }[] };
type Run = (cols: string) => PromiseLike<{ data: unknown; error: unknown }>;

/**
 * Runs a published-course list query and returns each course with its academy and, where the database has it, its fee.
 * `fee_paisa` exists from migration 25; on a database that has not had it yet the query is repeated without that column and every
 * course reads as free, exactly as before. `build` receives the column list and must add `academies!inner(slug, name)` itself.
 */
export async function listCourses(build: Run): Promise<ListedCourse[]> {
  const first = await build("id, slug, title, summary, fee_paisa, academies!inner(slug, name)");
  const res = first.error ? await build("id, slug, title, summary, academies!inner(slug, name)") : first;
  return ((res.data ?? []) as RawRow[]).flatMap((c) => {
    const academy = [c.academies].flat()[0];
    if (!academy) return [];
    const { academies: _academies, ...rest } = c;
    void _academies;
    return [{ ...rest, academy }];
  });
}
