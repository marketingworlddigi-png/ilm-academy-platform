import { describe, expect, it } from "vitest";
import { AUDIENCE_LABEL, AUDIENCE_ORDER, COURSES, courseBySlug, whoText } from "@/content/academy/courses";
import { LESSON_MINUTES } from "@/content/academy/fees";
import { buildAcademyLlmsFullTxt } from "@/lib/llms-academy";
import { sitePageFromForm, toSiteCourse } from "@/modules/academy-platform/site-page";
import { toImport } from "@/modules/academy-platform/site-courses";

describe("who each course is for", () => {
  it("every written course says who it is for, in the fixed order Kids, Men, Women, without repeats", () => {
    for (const c of COURSES) {
      expect(c.who.length, c.slug).toBeGreaterThan(0);
      expect(new Set(c.who).size, c.slug).toBe(c.who.length);
      expect(c.who, c.slug).toEqual(AUDIENCE_ORDER.filter((a) => c.who.includes(a)));
    }
  });

  it("keeps the courses that are for one group to that group, and the rest open", () => {
    expect(courseBySlug("islamic-studies-for-women")?.who).toEqual(["women"]);
    expect(courseBySlug("everyday-manners")?.who).toEqual(["kids"]);
    expect(courseBySlug("noorani-qaida")?.who).toEqual(["kids", "men", "women"]);
    expect(COURSES.filter((c) => c.who.length === 3).length).toBeGreaterThan(5);
  });

  it("reads the tags as a sentence", () => {
    expect(whoText([])).toBe("");
    expect(whoText(["women"])).toBe("Women only");
    expect(whoText(["kids"])).toBe("Kids only");
    expect(whoText(["men", "women"])).toBe("Men and women");
    expect(whoText(["women", "kids", "men"])).toBe("Kids, men and women");
    expect(AUDIENCE_LABEL).toEqual({ kids: "Kids", men: "Men", women: "Women" });
  });
});

describe("one lesson length for every course", () => {
  it("is 30 minutes, and no course carries its own length or an age limit any more", () => {
    expect(LESSON_MINUTES).toBe(30);
    for (const c of COURSES) {
      expect(c, c.slug).not.toHaveProperty("ages");
      expect(c, c.slug).not.toHaveProperty("classLength");
    }
  });

  it("is what the machine-readable course text and the dashboard import say", () => {
    const text = buildAcademyLlmsFullTxt();
    expect(text).toContain(`Lesson: ${LESSON_MINUTES} minutes.`);
    expect(text).toContain("For: Women only.");
    expect(text).not.toMatch(/Ages: |Lesson: \d+ to \d+ minutes/);
    const imported = toImport(courseBySlug("islamic-studies-for-women")!).description;
    expect(imported).toContain("For: Women only");
    expect(imported).toContain(`Lesson length: ${LESSON_MINUTES} minutes`);
    expect(imported).not.toContain("Ages:");
  });
});

describe("a course added in the dashboard", () => {
  const form = (who: string[]) => {
    const fd = new FormData();
    for (const w of who) fd.append("who", w);
    return fd;
  };
  const row = { slug: "new-one", title: "New One", summary: null, description: null, site_page: null, work: null, published_at: null };

  it("stores the ticked groups in the fixed order, whatever order they arrive in", () => {
    const r = sitePageFromForm(form(["women", "kids"]));
    expect(r).toEqual({ ok: true, page: { who: ["kids", "women"] } });
  });

  it("stores nothing when no box is ticked, and ignores a value that is not one of the three", () => {
    expect(sitePageFromForm(form([]))).toEqual({ ok: true, page: {} });
    expect(sitePageFromForm(form(["teens", "men"]))).toEqual({ ok: true, page: { who: ["men"] } });
  });

  it("shows the ticked groups on the website course, and an old stored age line is ignored", () => {
    expect(toSiteCourse({ ...row, site_page: { who: ["women", "men"] } }).who).toEqual(["men", "women"]);
    expect(toSiteCourse({ ...row, site_page: { ages: "6 and up", classLength: "45 minutes" } }).who).toEqual([]);
    expect(toSiteCourse(row)).not.toHaveProperty("ages");
  });
});
