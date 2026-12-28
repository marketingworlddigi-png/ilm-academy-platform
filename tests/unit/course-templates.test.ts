import { describe, expect, it } from "vitest";
import { COURSE_TEMPLATES, lessonCount, templateById } from "@/modules/academy-platform/course-templates";
import { courseSlugSchema } from "@/modules/courses/schemas";

// The limits create_course_from_outline() enforces (migration 35). A template that broke one would fail only when an academy picked it.
describe("course templates", () => {
  it("has unique ids and web addresses", () => {
    expect(new Set(COURSE_TEMPLATES.map((t) => t.id)).size).toBe(COURSE_TEMPLATES.length);
    expect(new Set(COURSE_TEMPLATES.map((t) => t.slug)).size).toBe(COURSE_TEMPLATES.length);
  });

  it.each(COURSE_TEMPLATES.map((t) => [t.id, t] as const))("%s fits the database limits", (_id, t) => {
    expect(t.name.length).toBeGreaterThanOrEqual(3);
    expect(t.name.length).toBeLessThanOrEqual(160);
    expect(courseSlugSchema.safeParse(t.slug).success).toBe(true);
    expect(t.summary.length).toBeLessThanOrEqual(300);
    expect(t.blurb.length).toBeGreaterThan(20);
    expect(t.outline.length).toBeGreaterThanOrEqual(1);
    expect(t.outline.length).toBeLessThanOrEqual(40);
    for (const m of t.outline) {
      expect(m.title.trim().length).toBeGreaterThanOrEqual(2);
      expect(m.title.length).toBeLessThanOrEqual(160);
      expect(m.lessons.length).toBeGreaterThanOrEqual(1);
      expect(m.lessons.length).toBeLessThanOrEqual(60);
      for (const l of m.lessons) {
        expect(l.trim().length).toBeGreaterThanOrEqual(2);
        expect(l.length).toBeLessThanOrEqual(160);
      }
    }
    expect(lessonCount(t)).toBeLessThanOrEqual(400);
  });

  it("has no repeated lesson inside a module and no emoji", () => {
    for (const t of COURSE_TEMPLATES) {
      for (const m of t.outline) expect(new Set(m.lessons).size, `${t.id}: ${m.title}`).toBe(m.lessons.length);
      expect(JSON.stringify(t)).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });

  it("numbers the forty-hadith outline 1 to 42 with nothing missed", () => {
    const t = templateById("forty-hadith")!;
    const numbered = t.outline.flatMap((m) => m.lessons).filter((l) => /^Hadith \d+$/.test(l)).map((l) => Number(l.split(" ")[1]));
    expect(numbered).toEqual(Array.from({ length: 42 }, (_, i) => i + 1));
  });

  it("finds a template by id and returns nothing for an unknown one", () => {
    expect(templateById("nazra")?.name).toMatch(/Qaida/);
    expect(templateById("nope")).toBeUndefined();
  });
});
