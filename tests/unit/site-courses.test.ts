import { afterEach, describe, expect, it, vi } from "vitest";

// The mode is read when a link is built, and some site constants are fixed when a module loads, so academy mode is set before any import runs.
vi.hoisted(() => { process.env.NEXT_PUBLIC_SITE_MODE = "academy"; });
import { COURSES } from "@/content/academy/courses";
import { academyPageHref, courseViewHref, houseSharePaths, isSiteCourse, siteCourseImports, toImport } from "@/modules/academy-platform/site-courses";

/**
 * The owner's academy dashboard lists the courses the website describes. Each one has to be accepted by create_course_from_outline
 * (slug pattern, title 3 to 160, summary up to 300, 1 to 40 modules, 1 to 60 lessons of 2 to 160), and the links between the dashboard
 * and the website have to go where the website really has a page.
 */
describe("the website's courses as dashboard courses", () => {
  const all = siteCourseImports();

  it("covers every course on the website, once each", () => {
    expect(all.map((c) => c.slug)).toEqual(COURSES.map((c) => c.slug));
    expect(new Set(all.map((c) => c.slug)).size).toBe(all.length);
  });

  it.each(all.map((c) => [c.slug, c] as const))("%s fits what the database accepts", (_slug, c) => {
    expect(c.slug).toMatch(/^[a-z0-9]([a-z0-9-]{1,58})[a-z0-9]$/);
    expect(c.title.length).toBeGreaterThanOrEqual(3);
    expect(c.title.length).toBeLessThanOrEqual(160);
    expect(c.summary.length).toBeGreaterThan(0);
    expect(c.summary.length).toBeLessThanOrEqual(300);
    expect(c.description.length).toBeLessThanOrEqual(5000);
    expect(c.outline.length).toBeGreaterThanOrEqual(1);
    expect(c.outline.length).toBeLessThanOrEqual(40);
    for (const m of c.outline) {
      expect(m.title.length).toBeGreaterThanOrEqual(2);
      expect(m.lessons.length).toBeGreaterThanOrEqual(1);
      expect(m.lessons.length).toBeLessThanOrEqual(60);
      for (const l of m.lessons) {
        expect(l.length).toBeGreaterThanOrEqual(2);
        expect(l.length).toBeLessThanOrEqual(160);
      }
    }
  });

  it("uses the course's own name and keeps its wording in the description", () => {
    const c = COURSES[0];
    const i = toImport(c);
    expect(i.title).toBe(c.name);
    expect(i.description).toContain(c.answer);
    expect(i.description).toContain(c.lesson);
    expect(i.description).toContain(c.time);
  });

  it("cuts a long line at a word, never in the middle of one", () => {
    const long = { ...COURSES[0], description: `${"word ".repeat(80)}end`, work: [`${"lesson ".repeat(40)}end`] };
    const i = toImport(long);
    expect(i.summary.length).toBeLessThanOrEqual(300);
    expect(i.summary.endsWith(".")).toBe(true);
    expect(i.summary).not.toMatch(/wor\.$/);
    expect(i.outline[0].lessons[0].length).toBeLessThanOrEqual(160);
  });

  it("knows which web addresses are website courses", () => {
    expect(isSiteCourse(COURSES[0].slug)).toBe(true);
    expect(isSiteCourse("not-a-course")).toBe(false);
    expect(isSiteCourse("qa-test-course")).toBe(false);
  });
});

describe("links between the dashboard and the website", () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  const slug = COURSES[0].slug;

  it("opens the website's home page from the owner's academy", () => {
    expect(academyPageHref("en-pk", "al-hikma-quran-academy", true)).toBe("/");
  });

  it("shows no page link for a partner academy, because the website has no storefront for it", () => {
    expect(academyPageHref("en-pk", "partner-academy", false)).toBeNull();
  });

  it("opens a website course page for the owner's academy, published or not", () => {
    expect(courseViewHref("en-pk", "al-hikma-quran-academy", slug, { house: true, published: false })).toBe(`/courses/${slug}`);
    expect(courseViewHref("en-pk", "al-hikma-quran-academy", slug, { house: true, published: true })).toBe(`/courses/${slug}`);
  });

  it("links a course the owner added once it is published, and not before; a partner academy's course never gets a link", () => {
    expect(courseViewHref("en-pk", "al-hikma-quran-academy", "my-extra-course", { house: true, published: true })).toBe("/courses/my-extra-course");
    expect(courseViewHref("en-pk", "al-hikma-quran-academy", "my-extra-course", { house: true, published: false })).toBeNull();
    expect(courseViewHref("en-pk", "partner-academy", slug, { house: false, published: true })).toBeNull();
  });

  it("hands the owner the website's home and enroll pages to share, not the switched-off marketplace addresses", () => {
    expect(houseSharePaths("en-pk", true)).toEqual({ page: "/", apply: "/enroll" });
  });

  it("gives a partner academy no website share addresses", () => {
    expect(houseSharePaths("en-pk", false)).toBeNull();
  });

  it("keeps the marketplace share addresses on the full platform, even for the owner's academy", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_MODE", "platform");
    expect(houseSharePaths("en-pk", true)).toBeNull();
  });

  it("keeps the old addresses on the full platform", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_MODE", "platform");
    expect(academyPageHref("en-pk", "noor-academy", false)).toBe("/en-pk/a/noor-academy");
    expect(courseViewHref("en-pk", "noor-academy", "qaida", { house: false, published: true })).toBe("/en-pk/courses/noor-academy/qaida");
    expect(courseViewHref("en-pk", "noor-academy", "qaida", { house: false, published: false })).toBeNull();
  });
});
