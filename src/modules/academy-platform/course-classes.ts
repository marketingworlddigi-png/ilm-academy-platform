import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getMyBatches, type MyBatchRow } from "./classroom";
import type { MyAcademy } from "./student";

/**
 * The batches a student is in, grouped by the course each batch belongs to (course id -> batches). A course the student is enrolled in
 * but has no batch for is simply absent from the map, which is how a page knows to say "not in a batch yet".
 *
 * Returns null when the database cannot say yet (migration 67 has not been run, or the student belongs to no academy), so a page never
 * tells a student they are missing from a batch on a guess. The course of each batch is read straight from academy_batches: row-level
 * security already lets a student read the batches they are an active member of, and nobody else's.
 */
export async function getMyBatchesByCourse(academies: MyAcademy[]): Promise<Map<string, MyBatchRow[]> | null> {
  if (academies.length === 0) return null;
  const groups = await Promise.all(academies.map((a) => getMyBatches(a.id)));
  if (groups.some((g) => g === null)) return null;

  const rows = groups.flatMap((g) => g ?? []);
  const byCourse = new Map<string, MyBatchRow[]>();
  if (rows.length === 0) return byCourse;

  const supabase = await createClient();
  const { data } = await supabase.from("academy_batches").select("id, course_id").in("id", rows.map((r) => r.batch_id));
  const courseOf = new Map((data ?? []).map((b) => [String(b.id), b.course_id ? String(b.course_id) : null]));
  for (const r of rows) {
    const course = courseOf.get(r.batch_id);
    if (course) byCourse.set(course, [...(byCourse.get(course) ?? []), r]);
  }
  return byCourse;
}
