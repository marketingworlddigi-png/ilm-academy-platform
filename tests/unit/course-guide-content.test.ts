import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => { process.env.NEXT_PUBLIC_SITE_MODE = "academy"; });
import fs from "node:fs";
import { COMPARE } from "@/content/academy/compare";
import { COURSES } from "@/content/academy/courses";
import { GROUP_MAX } from "@/content/academy/fees";

/**
 * The scannable parts of a course page: how long it usually takes, the usual order of the lessons, and the table that compares the ways
 * to learn. They repeat what the prose on the page says in a shorter form, so these checks keep the two from drifting apart.
 */

const read = (p: string) => fs.readFileSync(p, "utf8");

describe("how long a course usually takes", () => {
  it("is set on every built-in course, short enough for the strip at the top of the page", () => {
    for (const c of COURSES) {
      expect(c.typical, c.slug).toBeTruthy();
      expect((c.typical ?? "").length, c.slug).toBeLessThanOrEqual(40);
    }
  });

  it("says a range or an approximation, never a promise", () => {
    for (const c of COURSES) {
      expect(c.typical ?? "", c.slug).not.toMatch(/\b(?:guarantee|in just|only|within|fast|quick|instant)\b/i);
    }
  });

  it("keeps the first number consistent with the longer text about time on the same course", () => {
    // "3 to 6 months" in the strip must appear, in words or digits, in the prose: three to six months.
    const WORDS: Record<string, string> = { "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "8": "eight", "9": "nine", "12": "twelve", "1": "one" };
    const skip = new Set(["islam-for-new-muslims", "umrah-rulings"]);
    for (const c of COURSES.filter((x) => !skip.has(x.slug))) {
      const nums = (c.typical ?? "").match(/\d+/g) ?? [];
      const prose = c.time.toLowerCase();
      for (const n of nums) {
        const word = WORDS[n];
        expect(prose.includes(n) || (word && prose.includes(word)), `${c.slug}: ${n} is not in the time text`).toBeTruthy();
      }
    }
  });
});

describe("the usual order of the lessons", () => {
  const withSteps = COURSES.filter((c) => c.steps);

  it("is given for the courses where the order is part of what a student wants to know", () => {
    expect(withSteps.map((c) => c.slug).sort()).toEqual(["noorani-qaida", "quran-hifz", "quran-reading", "tafsir", "tajweed"]);
  });

  it("has a heading, a lead and at least three distinct steps with text", () => {
    for (const c of withSteps) {
      const s = c.steps!;
      expect(s.title.length, c.slug).toBeGreaterThan(8);
      expect(s.lead.length, c.slug).toBeGreaterThan(30);
      expect(s.items.length, c.slug).toBeGreaterThanOrEqual(3);
      expect(new Set(s.items.map((i) => i.h)).size, c.slug).toBe(s.items.length);
      for (const i of s.items) expect(i.p.length, `${c.slug}: ${i.h}`).toBeGreaterThan(15);
    }
  });

  it("teaches Tajweed in the order the course's own FAQ gives: makharij, sifat, noon and meem sakinah, madd, stopping", () => {
    const heads = COURSES.find((c) => c.slug === "tajweed")!.steps!.items.map((i) => i.h.toLowerCase());
    const at = (re: RegExp) => heads.findIndex((h) => re.test(h));
    const order = [at(/makharij/), at(/sifat/), at(/sakinah/), at(/madd/), at(/stopping/)];
    expect(order.every((n) => n >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("splits Hifz into the three parts its page already names: sabaq, sabqi and manzil", () => {
    const heads = COURSES.find((c) => c.slug === "quran-hifz")!.steps!.items.map((i) => i.h.toLowerCase()).join(" ");
    for (const w of ["sabaq", "sabqi", "manzil"]) expect(heads).toContain(w);
  });
});

describe("the ways to learn compared", () => {
  it("has four options and a full row of answers for each aspect", () => {
    expect(COMPARE.options).toHaveLength(4);
    expect(COMPARE.rows.length).toBeGreaterThanOrEqual(5);
    for (const r of COMPARE.rows) {
      expect(r.cells, r.label).toHaveLength(4);
      for (const cell of r.cells) expect(cell.length, r.label).toBeGreaterThan(10);
    }
  });

  it("uses the real group size from the fees, not a number typed twice", () => {
    expect(GROUP_MAX).toBe(4);
    const text = COMPARE.rows.flatMap((r) => r.cells).join(" ");
    expect(text).toContain("up to four");
  });

  it("names no other academy, app or company", () => {
    const text = JSON.stringify(COMPARE).toLowerCase();
    for (const name of ["al-azhar", "quranly", "tarteel", "bayyinah", "quran academy", "super muslim", "supermuslim", "noor academy"]) expect(text).not.toContain(name);
  });

  it("is on the How it works page, with the anchor the course pages link to", () => {
    const info = read("src/components/academy-site/pages/info.tsx");
    const courses = read("src/components/academy-site/pages/courses.tsx");
    expect(info).toContain('id="ways-to-learn"');
    expect(info).toContain("<CompareTable />");
    expect(courses).toContain("/how-it-works#ways-to-learn");
  });

  it("is a real table with a caption, column headers and row headers, so a screen reader can read it by row and column", () => {
    const src = read("src/components/academy-site/compare-table.tsx");
    expect(src).toContain("<caption");
    expect(src).toContain('scope="col"');
    expect(src).toContain('scope="row"');
  });
});

describe("the strip at the top of a course page", () => {
  it("can hold five facts and still lays them out in whole rows", () => {
    const src = read("src/components/academy-site/blocks.tsx");
    expect(src).toContain("5: ");
    expect(src).toContain("xl:grid-cols-5");
    expect(src).toContain("last:col-span-2");
  });

  it("shows the usual time as a fact, and leaves it out when a dashboard course has none", () => {
    const src = read("src/components/academy-site/pages/courses.tsx");
    expect(src).toContain('label: "Usually takes", value: c.typical');
    expect(src).toContain(".filter((f) => f.value)");
  });
});
