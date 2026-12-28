import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { COURSE_ART_SLUGS, CourseArt } from "@/components/academy-site/course-art";
import { COURSES, GROUP_ORDER } from "@/content/academy/courses";

const draw = (slug: string, group: (typeof GROUP_ORDER)[number]) => renderToStaticMarkup(createElement(CourseArt, { slug, group }));

describe("course card drawings", () => {
  it("every course we teach has a drawing of its own", () => {
    for (const c of COURSES) expect(COURSE_ART_SLUGS, c.slug).toContain(c.slug);
  });

  it("every drawing is a hidden svg and no two courses share one", () => {
    const seen = new Set<string>();
    for (const c of COURSES) {
      const svg = draw(c.slug, c.group);
      expect(svg).toMatch(/^<svg /);
      expect(svg).toContain('aria-hidden="true"');
      expect(seen.has(svg), `${c.slug} repeats another drawing`).toBe(false);
      seen.add(svg);
    }
  });

  it("draws shapes only, never words", () => {
    for (const c of COURSES) expect(draw(c.slug, c.group)).not.toContain("<text");
  });

  it("a course added later gets a drawing for its group, and each group has a different one", () => {
    const fallbacks = GROUP_ORDER.map((g) => draw("a-course-added-later", g));
    for (const svg of fallbacks) expect(svg).toContain("<svg ");
    expect(new Set(fallbacks).size).toBe(GROUP_ORDER.length);
  });
});
