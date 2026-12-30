import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { COURSES } from "@/content/academy/courses";
import { guideBySlug } from "@/content/academy/guides";
import { PLACES, PLACES_FAQ } from "@/content/academy/places";
import { FitList, PlaceIntro, PlaceStart, PlacesGlance, SameLessonTable } from "@/components/academy-site/places-parts";

// The country pages carry the fullest copy on the site, so these checks keep each one complete: every country has the same parts,
// every link in "where to start" goes somewhere real, and the tables a screen reader depends on keep their markup.

describe("country pages: content", () => {
  it("gives every country an introduction, ways it fits the week, a time table and enough questions", () => {
    for (const p of PLACES) {
      expect(p.intro, p.slug).toHaveLength(2);
      expect(p.fit.length, p.slug).toBeGreaterThanOrEqual(3);
      expect(p.sameLesson.rows.length, p.slug).toBeGreaterThanOrEqual(5);
      expect(p.sameLesson.lead.length, p.slug).toBeGreaterThan(20);
      expect(p.sameLesson.note.length, p.slug).toBeGreaterThan(20);
      expect(p.change.length, p.slug).toBeGreaterThan(10);
      expect(p.faq.length, p.slug).toBeGreaterThanOrEqual(6);
    }
  });

  it("has no empty strings and no repeated question on any country page", () => {
    for (const p of PLACES) {
      const all = [...p.intro, ...p.fit.flatMap((f) => [f.h, f.p]), ...p.sameLesson.rows.flatMap((r) => [r.where, r.time])];
      for (const x of all) expect(x.trim().length, `${p.slug}: ${x}`).toBeGreaterThan(0);
      const qs = p.faq.map((f) => f.q);
      expect(new Set(qs).size, p.slug).toBe(qs.length);
    }
  });

  it("only links to courses and guides that exist", () => {
    for (const p of PLACES) {
      expect(p.start.courses.length, p.slug).toBeGreaterThanOrEqual(3);
      expect(p.start.guides.length, p.slug).toBeGreaterThanOrEqual(3);
      for (const c of p.start.courses) expect(COURSES.some((x) => x.slug === c), `${p.slug}: course ${c}`).toBe(true);
      for (const g of p.start.guides) expect(guideBySlug(g), `${p.slug}: guide ${g}`).toBeTruthy();
    }
  });

  it("reads each cost answer from the fee table, in that country's currency", () => {
    const symbol: Record<string, string> = { USD: "$", GBP: "£", CAD: "C$", AUD: "A$", EUR: "€" };
    for (const p of PLACES) {
      const cost = p.faq.find((f) => /^How much/.test(f.q));
      expect(cost, p.slug).toBeTruthy();
      expect(cost!.a, p.slug).toContain(symbol[p.currency]);
    }
  });

  it("has a set of questions that apply in every country", () => {
    expect(PLACES_FAQ.length).toBeGreaterThanOrEqual(5);
    for (const f of PLACES_FAQ) { expect(f.q.endsWith("?")).toBe(true); expect(f.a.length).toBeGreaterThan(40); }
  });
});

describe("country pages: parts", () => {
  const usa = PLACES.find((p) => p.slug === "usa")!;

  it("sets the time table with a caption and a header on every row and column", () => {
    const html = renderToStaticMarkup(createElement(SameLessonTable, { place: usa }));
    expect(html).toContain("<caption");
    expect(html).toContain('scope="col"');
    expect(html.match(/scope="row"/g)?.length).toBe(usa.sameLesson.rows.length);
    for (const r of usa.sameLesson.rows) expect(html).toContain(r.where.split(" (")[0]);
  });

  it("numbers the ways lessons fit the week, in an ordered list", () => {
    const html = renderToStaticMarkup(createElement(FitList, { place: usa }));
    expect(html.startsWith("<ol")).toBe(true);
    expect(html.match(/<li/g)?.length).toBe(usa.fit.length);
  });

  it("opens with the introduction paragraphs", () => {
    const html = renderToStaticMarkup(createElement(PlaceIntro, { place: usa }));
    for (const para of usa.intro) expect(html).toContain(para.slice(0, 30));
  });

  it("links to the courses and guides it names", () => {
    const html = renderToStaticMarkup(createElement(PlaceStart, { place: usa }));
    for (const c of usa.start.courses) expect(html).toContain(`href="/courses/${c}"`);
    for (const g of usa.start.guides) expect(html).toContain(`href="/guides/${g}"`);
  });

  it("sets the five countries side by side, each linked, with its column named for a phone", () => {
    const html = renderToStaticMarkup(createElement(PlacesGlance));
    expect(html).toContain("<caption");
    expect(html.match(/scope="row"/g)?.length).toBe(PLACES.length);
    for (const p of PLACES) expect(html).toContain(`href="/online-quran-classes/${p.slug}"`);
    expect(html).toContain('data-label="Clocks change"');
  });
});
