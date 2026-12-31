import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  batchLine, groupPlacements, needsBatch, parseTarget, placementLines, targetValue, type PlacementRow,
} from "@/modules/academy-platform/placements";

const S1 = "11111111-1111-4111-8111-111111111111";
const S2 = "22222222-2222-4222-8222-222222222222";
const C1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const C2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const B1 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const B2 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const row = (over: Partial<PlacementRow>): PlacementRow => ({
  student_id: S1, course_id: C1, course_title: "Nazra", batch_id: null, batch_name: null, teacher_id: null, teacher_name: null, enrolled: true, ...over,
});

describe("groupPlacements", () => {
  it("is empty for no rows or a database that could not answer", () => {
    expect(groupPlacements([]).size).toBe(0);
    expect(groupPlacements(null).size).toBe(0);
    expect(groupPlacements(undefined).size).toBe(0);
  });

  it("keeps each student apart and sorts a student's courses by title", () => {
    const g = groupPlacements([
      row({ course_id: C2, course_title: "Tajweed" }),
      row({ course_id: C1, course_title: "Nazra" }),
      row({ student_id: S2, course_id: C1, course_title: "Nazra" }),
    ]);
    expect(g.get(S1)!.map((p) => p.courseTitle)).toEqual(["Nazra", "Tajweed"]);
    expect(g.get(S2)!.map((p) => p.courseTitle)).toEqual(["Nazra"]);
  });

  it("puts two batches of one course into one entry, and does not repeat a batch", () => {
    const g = groupPlacements([
      row({ batch_id: B1, batch_name: "Morning", teacher_id: "t1", teacher_name: "Ustadh One" }),
      row({ batch_id: B2, batch_name: "Evening", teacher_id: null }),
      row({ batch_id: B1, batch_name: "Morning", teacher_id: "t1", teacher_name: "Ustadh One" }),
    ]);
    const entry = g.get(S1)!;
    expect(entry).toHaveLength(1);
    expect(entry[0].batches.map((b) => b.name)).toEqual(["Morning", "Evening"]);
  });

  it("names a batch that belongs to no course", () => {
    const g = groupPlacements([row({ course_id: null, course_title: null, batch_id: B1, batch_name: "Open circle" })]);
    expect(g.get(S1)![0].courseTitle).toBe("Not tied to a course");
    expect(g.get(S1)![0].courseId).toBeNull();
  });
});

describe("batchLine", () => {
  it("shows the batch and its teacher, or says there is none", () => {
    expect(batchLine({ id: B1, name: "Morning", teacherId: "t1", teacherName: "Ustadh One" })).toBe("Morning \u00b7 Ustadh One");
    expect(batchLine({ id: B1, name: "Morning", teacherId: null, teacherName: null })).toBe("Morning \u00b7 no teacher yet");
    expect(batchLine({ id: B1, name: "Morning", teacherId: "t1", teacherName: null })).toBe("Morning \u00b7 a teacher");
  });
});

describe("needsBatch", () => {
  it("is true only for someone enrolled in a course with no batch for it", () => {
    expect(needsBatch(groupPlacements([row({})]).get(S1))).toBe(true);
    expect(needsBatch(groupPlacements([row({ batch_id: B1, batch_name: "Morning" })]).get(S1))).toBe(false);
    expect(needsBatch(groupPlacements([row({ enrolled: false, batch_id: B1, batch_name: "Morning" })]).get(S1))).toBe(false);
    expect(needsBatch(groupPlacements([row({ course_id: null, course_title: null, batch_id: B1, batch_name: "Open" })]).get(S1))).toBe(false);
    expect(needsBatch(undefined)).toBe(false);
  });

  it("is true if any one course is missing a batch", () => {
    const g = groupPlacements([
      row({ batch_id: B1, batch_name: "Morning" }),
      row({ course_id: C2, course_title: "Tajweed" }),
    ]);
    expect(needsBatch(g.get(S1))).toBe(true);
  });
});

describe("placementLines", () => {
  it("is empty for nobody", () => {
    expect(placementLines(undefined)).toEqual({ lines: [], more: 0 });
  });

  it("marks a missing batch as something to do and a batch with a teacher as fine", () => {
    const g = groupPlacements([
      row({ batch_id: B1, batch_name: "Morning", teacher_id: "t1", teacher_name: "Ustadh One" }),
      row({ course_id: C2, course_title: "Tajweed" }),
    ]);
    const { lines } = placementLines(g.get(S1));
    expect(lines[0]).toMatchObject({ course: "Nazra", detail: "Morning \u00b7 Ustadh One", tone: "ok" });
    expect(lines[1]).toMatchObject({ course: "Tajweed", detail: "No batch yet", tone: "gap" });
  });

  it("flags a batch of a course the student is not enrolled in", () => {
    const g = groupPlacements([row({ enrolled: false, batch_id: B1, batch_name: "Morning" })]);
    const { lines } = placementLines(g.get(S1));
    expect(lines[0].tone).toBe("gap");
    expect(lines[0].detail).toContain("not enrolled in the course yet");
  });

  it("caps the lines and counts the rest", () => {
    const rows = ["A", "B", "C", "D", "E"].map((t, i) => row({ course_id: `00000000-0000-4000-8000-00000000000${i}`, course_title: `Course ${t}` }));
    const { lines, more } = placementLines(groupPlacements(rows).get(S1), 3);
    expect(lines).toHaveLength(3);
    expect(more).toBe(2);
    expect(new Set(lines.map((l) => l.key)).size).toBe(3);
  });
});

describe("targetValue and parseTarget", () => {
  it("round-trips a course, a batch, or both", () => {
    expect(parseTarget(targetValue(C1, B1))).toEqual({ course: C1, batch: B1 });
    expect(parseTarget(targetValue(C1, null))).toEqual({ course: C1, batch: null });
    expect(parseTarget(targetValue(null, B1))).toEqual({ course: null, batch: B1 });
  });

  it("refuses anything that is not a real choice", () => {
    expect(parseTarget("|")).toBeNull();
    expect(parseTarget("")).toBeNull();
    expect(parseTarget(null)).toBeNull();
    expect(parseTarget(42)).toBeNull();
    expect(parseTarget(`${C1}|${B1}|extra`)).toBeNull();
    expect(parseTarget("not-an-id|")).toBeNull();
    expect(parseTarget(`${C1}|drop table`)).toBeNull();
  });
});

describe("where the pieces are wired in", () => {
  const read = (p: string) => readFileSync(p, "utf8");

  it("the Students list shows classes, a gap filter and the menu item, and keeps the old count before migration 66", () => {
    const src = read("src/app/[locale]/academy/[slug]/students/page.tsx");
    expect(src).toContain("getStudentPlacements");
    expect(src).toContain("Not in a batch");
    expect(src).toContain("Classes and teacher");
    expect(src).toContain("s.course_count");
  });

  it("placing and taking out go through the database functions, which check the permission", () => {
    const src = read("src/app/[locale]/student-placement-actions.ts");
    expect(src).toContain('rpc("place_student"');
    expect(src).toContain('rpc("remove_batch_student"');
    expect(src).toContain("parseTarget");
  });

  it("the student's page asks for the students permission and shows an update note before migration 66", () => {
    const src = read("src/app/[locale]/academy/[slug]/students/[student]/classes/page.tsx");
    expect(src).toContain('"students"');
    expect(src).toContain("Needs a database update");
  });
});
