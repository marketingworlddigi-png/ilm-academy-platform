import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

// What a student sees of the academies they belong to: their own fees, classes and attendance. Everything here reads through
// row-level security, so a student only ever gets their own rows.

export type MyAcademy = { id: string; slug: string; name: string };

/** The academies where the signed-in person is an active student, by name. */
export const getMyAcademies = cache(async (userId: string): Promise<MyAcademy[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("memberships").select("academy_id, academies!inner(id, slug, name)").eq("user_id", userId).eq("role", "student").eq("status", "active");
  const out: MyAcademy[] = [];
  for (const m of data ?? []) {
    const a = [m.academies].flat()[0];
    if (a && !out.some((x) => x.id === a.id)) out.push({ id: String(a.id), slug: String(a.slug), name: String(a.name) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
});

/**
 * The student's own roll number in each academy they belong to (migration 71), by academy id. A student can read their own membership row,
 * so this needs no function. Empty until that migration is run, so nothing shows a number yet.
 */
export const getMyRollCodes = cache(async (userId: string): Promise<Map<string, string>> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("memberships").select("academy_id, roll_code").eq("user_id", userId).eq("role", "student").eq("status", "active");
  const out = new Map<string, string>();
  if (error) return out;
  for (const m of data ?? []) if (m.roll_code) out.set(String(m.academy_id), String(m.roll_code));
  return out;
});

export type MyClass = {
  id: string; batch_id: string; batch_name: string; academy_id: string; academy_name: string; title: string;
  starts_at: string; ends_at: string; join_url: string | null; note: string | null;
};

/** The student's classes from the start of today onward (scheduled only), soonest first. Batch join links are used when a class has none of its own. */
export const getMyClasses = cache(async (academies: MyAcademy[], sinceIso: string, limit = 60): Promise<MyClass[]> => {
  if (academies.length === 0) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("class_sessions")
    .select("id, batch_id, title, starts_at, ends_at, join_url, note, academy_batches!inner(name, academy_id, join_url)")
    .eq("status", "scheduled").gte("ends_at", sinceIso).order("starts_at", { ascending: true }).limit(limit);
  const names = new Map(academies.map((a) => [a.id, a.name]));
  return (data ?? []).flatMap((s) => {
    const b = [s.academy_batches].flat()[0];
    if (!b || !names.has(b.academy_id)) return [];
    return [{
      id: s.id, batch_id: s.batch_id, batch_name: b.name, academy_id: b.academy_id, academy_name: names.get(b.academy_id) ?? "", title: s.title,
      starts_at: s.starts_at, ends_at: s.ends_at, join_url: s.join_url ?? b.join_url ?? null, note: s.note,
    }];
  });
});
