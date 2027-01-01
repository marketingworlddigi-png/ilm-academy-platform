import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Migration 67 wiring: a student reads their own batches through my_batches, and the batch page says the course comes with the batch.

const read = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const classes = read("src/app/[locale]/learn/classes/page.tsx");
const classesView = read("src/components/student/classes-view.tsx");
const classroom = read("src/modules/academy-platform/classroom.ts");
const actions = read("src/app/[locale]/academy-classroom-actions.ts");
const catalogue = read("src/lib/i18n/messages/student-academy.ts");
const migration = read("supabase/migrations/20261231000067_batch_add_enrols.sql");
const combined = read("supabase/combined-migrations-67.sql");

describe("student's own batches", () => {
  it("reads them through my_batches and falls back to nothing before the migration", () => {
    expect(classroom).toContain('call<MyBatchRow[]>("my_batches", { p_academy: academyId })');
    expect(classes).toContain("getMyBatches(a.id)) ?? []");
  });

  it("shows the batch, course and teacher beside the timetable, and a calm note when there is no batch", () => {
    expect(classes).toContain("batches={batches}");
    expect(classesView).toContain("batches.length === 0");
    expect(classesView).toContain('t("My batches")');
    expect(classesView).toContain('t("Coming up")');
    for (const s of ["Teacher: {name}", "Teacher to be confirmed", "No class scheduled yet"]) expect(classesView).toContain(`t("${s}"`);
  });

  it("has an Urdu and an Arabic line for every new student-facing string", () => {
    for (const s of ["My batches", "Teacher: {name}", "Teacher to be confirmed", "Your next class is in the timetable below.", "No class scheduled yet"]) {
      expect(catalogue).toMatch(new RegExp(`\\["${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}", "[^"]+", "[^"]+"\\]`));
    }
  });
});

describe("adding to a batch says the course comes with it", () => {
  it("tells the person adding that the course is enrolled too", () => {
    expect(actions).toContain("If the batch has a course, they are enrolled in it too.");
  });
});

describe("migration 67", () => {
  it("replaces add_batch_students and adds my_batches, both locked to signed-in people", () => {
    expect(migration).toContain("create or replace function public.add_batch_students(p_batch uuid, p_students uuid[])");
    expect(migration).toContain("create or replace function public.my_batches(p_academy uuid)");
    expect(migration).toContain("revoke execute on function public.add_batch_students(uuid, uuid[]) from public, anon;");
    expect(migration).toContain("revoke execute on function public.my_batches(uuid) from public, anon;");
    expect(migration).toContain("grant execute on function public.my_batches(uuid) to authenticated;");
  });

  it("switches the batch-filling rule off while it enrols, and back on afterwards", () => {
    const i = migration.indexOf("set_config('app.skip_auto_batch', '1', true)");
    const j = migration.indexOf("set_config('app.skip_auto_batch', '', true)");
    expect(i).toBeGreaterThan(-1);
    expect(j).toBeGreaterThan(i);
  });

  it("ships the paste file with the same migration inside it", () => {
    expect(combined).toContain("-- ===== 20261231000067_batch_add_enrols.sql =====");
    expect(combined.endsWith(migration) || combined.trimEnd().endsWith(migration.trimEnd())).toBe(true);
  });
});
