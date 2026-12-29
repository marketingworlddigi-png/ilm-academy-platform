import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getBatches, getRoster, getSessions, type BatchRow, type RosterRow, type SessionRow } from "./classroom";

// What a teacher sees: the academies that gave them an instructor seat, and the batches assigned to them. Reads go through
// row-level security, which already limits a teacher to their own batches; the filter on teacher_id is here as well because
// an administrator who is also a teacher can see every batch of the academy.

export type TeachingAcademy = { id: string; slug: string; name: string };
export type TeachingBatch = { batch: BatchRow; academy: TeachingAcademy; sessions: SessionRow[]; roster: RosterRow[] };

/** The academies where the signed-in person is an active teacher, by name. */
export const getTeachingAcademies = cache(async (userId: string): Promise<TeachingAcademy[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("memberships").select("academy_id, academies!inner(id, slug, name)")
    .eq("user_id", userId).eq("role", "instructor").eq("status", "active");
  const out: TeachingAcademy[] = [];
  for (const m of data ?? []) {
    const a = [m.academies].flat()[0];
    if (a && !out.some((x) => x.id === a.id)) out.push({ id: String(a.id), slug: String(a.slug), name: String(a.name) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
});

/** The batches assigned to this teacher that are still going (open or running), each with its classes and students. */
export const getMyTeaching = cache(async (userId: string, academies: TeachingAcademy[]): Promise<TeachingBatch[]> => {
  const perAcademy = await Promise.all(academies.map(async (academy) => {
    const all = (await getBatches(academy.id)) ?? [];
    const mine = all.filter((b) => b.teacher_id === userId && (b.status === "open" || b.status === "running"));
    return Promise.all(mine.map(async (batch): Promise<TeachingBatch> => {
      const [sessions, roster] = await Promise.all([getSessions(batch.id), getRoster(batch.id)]);
      return { batch, academy, sessions, roster: (roster ?? []).filter((r) => r.status === "active") };
    }));
  }));
  return perAcademy.flat();
});

/** One batch of this teacher, or null when it is not theirs (the attendance page uses this to refuse anyone else's batch). */
export async function getMyBatch(userId: string, batchId: string): Promise<TeachingBatch | null> {
  const academies = await getTeachingAcademies(userId);
  const found = (await getMyTeaching(userId, academies)).find((b) => b.batch.id === batchId);
  return found ?? null;
}
