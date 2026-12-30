import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TRIAL_HREF } from "@/content/academy/brand";
import { COMPARE } from "@/content/academy/compare";
import { HOW } from "@/content/academy/policies";
import { CompareTable } from "@/components/academy-site/compare-table";
import { CompareNote, HowGlance, HowJourney, HowNeeds, HowPlanBand, HowWeek } from "@/components/academy-site/how-visuals";
import { WEEK } from "@/components/academy-site/blocks";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const count = (hay: string, needle: string) => hay.split(needle).length - 1;

describe("the How it works journey", () => {
  const out = html(createElement(HowJourney));

  it("shows every step once, with its own heading, text and timing", () => {
    expect(HOW.steps).toHaveLength(6);
    for (const s of HOW.steps) {
      expect(out).toContain(`>${s.h}</h3>`);
      expect(out).toContain(s.when);
      expect(out).toContain(s.p.replace(/&/g, "&amp;"));
    }
    expect(count(out, "<h3 ")).toBe(HOW.steps.length);
  });

  it("numbers the steps in order and hides the decorative numerals from screen readers", () => {
    for (let i = 1; i <= HOW.steps.length; i++) expect(out).toContain(`>${String(i).padStart(2, "0")}</span>`);
    expect(out).toMatch(/<ol /);
    expect(count(out, 'aria-hidden="true"')).toBeGreaterThanOrEqual(HOW.steps.length * 2);
  });

  it("puts the free trial button on the first step only", () => {
    expect(count(out, `href="${TRIAL_HREF}"`)).toBe(1);
    expect(out.indexOf(`href="${TRIAL_HREF}"`)).toBeLessThan(out.indexOf(HOW.steps[1].h));
  });

  it("draws the line as you scroll and brings each step in from alternating sides", () => {
    expect(out).toContain("m-draw-y");
    expect(out).toContain("m-row");
    expect(out).toContain("m-from-end");
    expect(out).toContain("m-node");
  });
});

describe("the rest of the How it works page", () => {
  it("lists the at-a-glance facts and every need from the content", () => {
    const glance = html(createElement(HowGlance));
    for (const g of HOW.glance) expect(glance).toContain(g);
    const needs = html(createElement(HowNeeds));
    for (const n of HOW.needs) expect(needs).toContain(n);
    expect(needs).toContain("What you need for a lesson");
  });

  it("draws the example week from the same days the home page uses, and says what kind of week it is", () => {
    const out = html(createElement(HowWeek));
    for (const d of WEEK) expect(out).toContain(d.note);
    const lessons = WEEK.filter((d) => d.lesson).length;
    expect(out).toContain(`${lessons} lessons`);
    expect(out).toContain("1 day of rest");
    expect(out).toContain("Only an example");
  });

  it("links the plan band to the fees page and to the term plans", () => {
    const out = html(createElement(HowPlanBand));
    expect(out).toContain('href="/fees"');
    expect(out).toContain('href="/fees#term-plans"');
  });

  it("is built from these pieces in the page, in reading order", () => {
    const all = read("src/components/academy-site/pages/info.tsx");
    const src = all.slice(all.indexOf("export function HowPage"), all.indexOf("export function AboutPage"));
    const order = ["<HowGlance />", "<HowJourney />", "<HowNeeds />", "<HowWeek />", "<HowPlanBand />", "<CompareTable />", "<CompareNote", "<TrialBand />"].map((t) => src.indexOf(t));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe("the comparison table and its note", () => {
  const out = html(createElement(CompareTable));

  it("gives the first column a visible heading instead of leaving it empty", () => {
    expect(out).toMatch(/<th scope="col"[^>]*>Compare by<\/th>/);
    expect(out).not.toContain('<span class="sr-only">What it is like</span>');
  });

  it("sets the row labels larger than the answers they sit beside", () => {
    const src = read("src/components/academy-site/compare-table.tsx");
    expect(src).toContain("md:text-[1.35rem]");
    expect(src).not.toContain("md:text-base");
    for (const r of COMPARE.rows) expect(out).toContain(r.label);
  });

  it("shows the closing note as a titled block, not a small line", () => {
    const note = html(createElement(CompareNote, { title: COMPARE.footTitle, children: COMPARE.foot }));
    expect(note).toContain(`>${COMPARE.footTitle}</h3>`);
    expect(note).toContain("text-lg");
    expect(COMPARE.foot.startsWith("A mosque class or an app")).toBe(true);
    expect(read("src/components/academy-site/pages/info.tsx")).not.toContain("{COMPARE.foot}</p>");
  });
});
