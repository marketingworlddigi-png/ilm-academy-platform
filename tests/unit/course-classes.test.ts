import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// What a student sees under each course: the batch, the teacher and the next class, or a plain note when they are not in a batch yet.

const batchRows = vi.hoisted(() => ({ data: [] as { id: string; course_id: string | null }[], asked: [] as unknown[] }));
const mine = vi.hoisted(() => ({ byAcademy: {} as Record<string, unknown> }));

vi.mock("@/modules/academy-platform/classroom", () => ({ getMyBatches: async (a: string) => (a in mine.byAcademy ? mine.byAcademy[a] : []) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => ({
      select: () => ({ in: async (_col: string, ids: unknown[]) => { batchRows.asked.push(table, ids); return { data: batchRows.data }; } }),
    }),
  }),
}));

import { CourseClasses } from "@/components/course-classes";
import { getMyBatchesByCourse } from "@/modules/academy-platform/course-classes";
import { getT } from "@/lib/i18n/t";

const read = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const academy = (id: string) => ({ id, slug: id, name: id });
const row = (id: string, name = id, extra: Record<string, unknown> = {}) =>
  ({ batch_id: id, batch_name: name, course_title: null, teacher_name: null, next_class: null, ...extra });

beforeEach(() => { batchRows.data = []; batchRows.asked = []; mine.byAcademy = {}; });

describe("getMyBatchesByCourse", () => {
  it("cannot say when the student belongs to no academy", async () => {
    expect(await getMyBatchesByCourse([])).toBeNull();
  });

  it("cannot say before the database has my_batches (so no one is told they are missing from a batch on a guess)", async () => {
    mine.byAcademy = { a1: [row("b1")], a2: null };
    expect(await getMyBatchesByCourse([academy("a1"), academy("a2")])).toBeNull();
  });

  it("is an empty map for a student in no batch, without asking the database about batches", async () => {
    const out = await getMyBatchesByCourse([academy("a1")]);
    expect(out).toEqual(new Map());
    expect(batchRows.asked).toEqual([]);
  });

  it("groups the student's batches by the course of each batch", async () => {
    mine.byAcademy = { a1: [row("b1"), row("b2")], a2: [row("b3")] };
    batchRows.data = [{ id: "b1", course_id: "sarf" }, { id: "b2", course_id: "nahw" }, { id: "b3", course_id: "sarf" }];
    const out = await getMyBatchesByCourse([academy("a1"), academy("a2")]);
    expect([...out!.keys()].sort()).toEqual(["nahw", "sarf"]);
    expect(out!.get("sarf")!.map((b) => b.batch_id)).toEqual(["b1", "b3"]);
    expect(out!.get("nahw")!.map((b) => b.batch_id)).toEqual(["b2"]);
    expect(batchRows.asked).toEqual(["academy_batches", ["b1", "b2", "b3"]]);
  });

  it("leaves a batch with no course out of every course", async () => {
    mine.byAcademy = { a1: [row("b1")] };
    batchRows.data = [{ id: "b1", course_id: null }];
    expect(await getMyBatchesByCourse([academy("a1")])).toEqual(new Map());
  });
});

const t = getT("en-pk");
const draw = (rows: ReturnType<typeof row>[] | null, tell = true) =>
  renderToStaticMarkup(createElement(CourseClasses, { rows: rows as never, tell, locale: "en-pk", tag: "en-GB", t }));

describe("the block under a course", () => {
  it("draws nothing when the database cannot say yet", () => {
    expect(draw(null)).toBe("");
  });

  it("says plainly that the student is not in a batch yet, on the academy's own site only", () => {
    expect(draw([])).toContain("You are enrolled, but you are not in a batch yet.");
    expect(draw([], false)).toBe("");
  });

  it("shows the batch, the teacher and the next class, in the clock the server knows", () => {
    const out = draw([row("b1", "Sarf Evening", { teacher_name: "Ustadh One", next_class: "2027-01-05T12:00:00Z" })]);
    expect(out).toContain("Sarf Evening");
    expect(out).toContain("Teacher: Ustadh One");
    expect(out).toContain("Next class:");
    expect(out).toContain("Tuesday 5 January");
    expect(out).toContain("5:00");
    expect(out).toContain("Pakistan time");
    expect(out).toMatch(/href="[^"]*\/learn\/classes"/);
  });

  it("says so when no class is scheduled or the teacher is not set", () => {
    const out = draw([row("b1", "Sarf Evening")]);
    expect(out).toContain("Teacher to be confirmed");
    expect(out).toContain("No class scheduled yet");
    expect(out).not.toContain("Next class:");
  });
});

describe("wiring", () => {
  const learn = read("src/app/[locale]/learn/page.tsx");
  const classes = read("src/app/[locale]/learn/classes/page.tsx");
  const classesView = read("src/components/student/classes-view.tsx");
  const catalogue = read("src/lib/i18n/messages/student-academy.ts");

  it("puts the block under every course card on My learning", () => {
    expect(learn).toContain("getMyBatchesByCourse(academies)");
    expect(learn).toContain("<CourseClasses rows={batchesByCourse ? (batchesByCourse.get(c.id) ?? []) : null} tell={isAcademyMode()}");
  });

  it("warns about an unplaced course on My classes only on the academy's own site", () => {
    expect(classes).toContain("if (isAcademyMode()) {");
    expect(classes).toContain("unplaced={unplaced}");
    expect(classesView).toContain("unplaced.length > 0");
    expect(classesView.indexOf("unplaced.length > 0")).toBeLessThan(classesView.indexOf('<Panel title={t("My batches")}'));
  });

  it("has an Urdu and an Arabic line for every new student-facing string", () => {
    for (const s of [
      "Next class:", "Pakistan time",
      "You are enrolled, but you are not in a batch yet. When your academy adds you to one, your teacher and class times show here.",
      "You are enrolled in {course}, but you are not in a batch yet. When your academy adds you to one, its classes show here.",
    ]) {
      expect(catalogue).toMatch(new RegExp(`\\["${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}", "[^"]+", "[^"]+"\\]`));
    }
  });
});
