// Where each student sits: course, batch and the batch's teacher (migration 66). Pure helpers, no database, so the Students list and the
// student's "Classes and teacher" page read the same rows the same way. A student's teacher is the teacher of their batch.

export type PlacementRow = {
  student_id: string;
  course_id: string | null;
  course_title: string | null;
  batch_id: string | null;
  batch_name: string | null;
  teacher_id: string | null;
  teacher_name: string | null;
  /** False when the student is in a batch of a course they are not enrolled in. */
  enrolled: boolean;
};

export type PlacedBatch = { id: string; name: string; teacherId: string | null; teacherName: string | null };

/** One course a student is part of, with the batches they sit in for it (usually one, sometimes none). */
export type CoursePlacement = {
  /** Null for a batch that is not tied to any course. */
  courseId: string | null;
  courseTitle: string;
  enrolled: boolean;
  batches: PlacedBatch[];
};

export const NO_COURSE_TITLE = "Not tied to a course";

/** Group the flat rows by student, and within a student by course, so two batches of one course are one entry with two batches. */
export function groupPlacements(rows: PlacementRow[] | null | undefined): Map<string, CoursePlacement[]> {
  const out = new Map<string, CoursePlacement[]>();
  for (const r of rows ?? []) {
    const list = out.get(r.student_id) ?? [];
    let entry = list.find((p) => p.courseId === r.course_id);
    if (!entry) {
      entry = { courseId: r.course_id, courseTitle: r.course_title ?? NO_COURSE_TITLE, enrolled: r.enrolled, batches: [] };
      list.push(entry);
    }
    if (r.batch_id && r.batch_name && !entry.batches.some((b) => b.id === r.batch_id)) {
      entry.batches.push({ id: r.batch_id, name: r.batch_name, teacherId: r.teacher_id, teacherName: r.teacher_name });
    }
    out.set(r.student_id, list);
  }
  for (const list of out.values()) list.sort((a, b) => a.courseTitle.localeCompare(b.courseTitle));
  return out;
}

/** "Morning group · Ustadh Ali", or "Morning group · no teacher yet" when the batch has nobody assigned. */
export function batchLine(b: PlacedBatch): string {
  return `${b.name} \u00b7 ${b.teacherName ?? (b.teacherId ? "a teacher" : "no teacher yet")}`;
}

/** True for a student who is enrolled in at least one course but sits in no batch for it: the gap to fill. */
export function needsBatch(placements: CoursePlacement[] | undefined): boolean {
  return (placements ?? []).some((p) => p.enrolled && p.courseId !== null && p.batches.length === 0);
}

export type PlacementLine = {
  key: string;
  course: string;
  /** The batch and teacher, or what is missing. */
  detail: string;
  /** "gap" when something needs doing: no batch yet, or not enrolled in the batch's course. */
  tone: "ok" | "gap";
};

/** The short lines the Students list shows under a name: one line per course (or per batch when a course has several). */
export function placementLines(placements: CoursePlacement[] | undefined, max = 3): { lines: PlacementLine[]; more: number } {
  const all: PlacementLine[] = [];
  for (const p of placements ?? []) {
    if (p.batches.length === 0) {
      all.push({ key: `${p.courseId}:none`, course: p.courseTitle, detail: "No batch yet", tone: "gap" });
      continue;
    }
    for (const b of p.batches) {
      all.push({
        key: `${p.courseId}:${b.id}`,
        course: p.courseTitle,
        detail: p.enrolled || p.courseId === null ? batchLine(b) : `${batchLine(b)} (not enrolled in the course yet)`,
        tone: p.enrolled || p.courseId === null ? "ok" : "gap",
      });
    }
  }
  return { lines: all.slice(0, max), more: Math.max(all.length - max, 0) };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The value of a choice in the page's selects: a course, a batch, or both ("course|batch"). Either side may be empty. */
export const targetValue = (courseId: string | null, batchId: string | null) => `${courseId ?? ""}|${batchId ?? ""}`;

/** Reads a choice back. Null unless it names at least a course or a batch, and every id that is there is a real id. */
export function parseTarget(raw: unknown): { course: string | null; batch: string | null } | null {
  if (typeof raw !== "string") return null;
  const [course = "", batch = "", extra] = raw.split("|");
  if (extra !== undefined) return null;
  if ((course && !UUID.test(course)) || (batch && !UUID.test(batch))) return null;
  if (!course && !batch) return null;
  return { course: course || null, batch: batch || null };
}
