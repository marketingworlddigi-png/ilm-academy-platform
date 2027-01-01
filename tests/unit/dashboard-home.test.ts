import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Hero, QuickTiles } from "@/components/dash/ui";
import type { BatchRow } from "@/modules/academy-platform/classroom";
import { classesToday, classesTodayText, greeting, nextClassAfterToday, todayLine } from "@/modules/academy-platform/today";

// 2027-01-01 at 08:00 in Pakistan (UTC+5, no daylight saving) is 03:00 UTC.
const MORNING = Date.parse("2027-01-01T03:00:00Z");

function batch(over: Partial<BatchRow>): BatchRow {
  return {
    id: "b1", academy_id: "a1", course_id: null, name: "Evening Batch", description: null, teacher_id: null, join_url: null, starts_on: null, ends_on: null,
    capacity: null, status: "running", created_at: "2026-12-01T00:00:00Z", students: 3, next_class: null, course_title: null, teacher_name: null,
    auto_fill: false, kind: "group", ...over,
  };
}

describe("the greeting and the date", () => {
  it("follows Pakistan time, not the server's", () => {
    expect(greeting(MORNING)).toBe("Good morning");
    expect(greeting(Date.parse("2027-01-01T08:00:00Z"))).toBe("Good afternoon"); // 13:00 in Pakistan
    expect(greeting(Date.parse("2027-01-01T15:00:00Z"))).toBe("Good evening"); // 20:00 in Pakistan
  });
  it("uses the Pakistani date around midnight", () => {
    // 20:30 UTC on 31 December is already 1:30 on 1 January in Pakistan.
    expect(todayLine(Date.parse("2026-12-31T20:30:00Z"))).toBe("Friday 1 January");
  });
});

describe("which classes fall today", () => {
  it("lists today's classes earliest first and leaves out other days", () => {
    const rows = [
      batch({ id: "late", name: "Late", next_class: "2027-01-01T14:00:00Z" }),
      batch({ id: "early", name: "Early", next_class: "2027-01-01T04:00:00Z" }),
      batch({ id: "tomorrow", name: "Tomorrow", next_class: "2027-01-02T04:00:00Z" }),
      batch({ id: "none", name: "None", next_class: null }),
    ];
    const today = classesToday(rows, MORNING);
    expect(today.map((t) => t.batch.id)).toEqual(["early", "late"]);
    expect(today[0].time).toMatch(/9:00/);
  });
  it("gives an empty list when the database cannot say yet", () => {
    expect(classesToday(null, MORNING)).toEqual([]);
    expect(nextClassAfterToday(null, MORNING)).toBeNull();
  });
  it("finds the soonest class after today", () => {
    const rows = [
      batch({ id: "later", next_class: "2027-01-05T04:00:00Z" }),
      batch({ id: "soon", next_class: "2027-01-02T04:00:00Z" }),
      batch({ id: "today", next_class: "2027-01-01T04:00:00Z" }),
    ];
    expect(nextClassAfterToday(rows, MORNING)?.batch.id).toBe("soon");
    expect(nextClassAfterToday([batch({ next_class: "2027-01-01T04:00:00Z" })], MORNING)).toBeNull();
  });
  it("words the count", () => {
    expect(classesTodayText(0)).toBe("None today");
    expect(classesTodayText(1)).toBe("1 class");
    expect(classesTodayText(4)).toBe("4 classes");
  });
});

describe("the top band and the shortcut tiles", () => {
  const html = renderToStaticMarkup(createElement(Hero, {
    kicker: "Good morning · Friday 1 January", title: "Example Academy", lead: "2 classes today, the first at 9:00 am.",
    figures: [
      { label: "Classes today", value: 2, href: "/academy/x/classes", hint: "First at 9:00 am" },
      { label: "Needs your answer", value: 3, tone: "warn", hint: "Requests, applications, questions" },
    ],
  }));
  it("shows the greeting, the name, the line and every figure", () => {
    expect(html).toContain("Good morning");
    expect(html).toContain("Example Academy");
    expect(html).toContain("2 classes today");
    expect(html).toContain("Classes today");
    expect(html).toContain("Needs your answer");
  });
  it("makes a figure a link only when it has somewhere to go", () => {
    expect(html).toContain('href="/academy/x/classes"');
    expect((html.match(/<a /g) ?? []).length).toBe(1);
  });
  it("marks a figure that needs attention in gold", () => {
    expect(html).toMatch(/text-gold">3</);
  });
  it("is a list of figures, not a definition list with links inside", () => {
    expect(html).toContain("<ul");
    expect(html).not.toContain("<dl");
  });
  it("draws one link per shortcut and names the group for screen readers", () => {
    const tiles = renderToStaticMarkup(createElement(QuickTiles, {
      label: "Shortcuts", items: [
        { href: "/a", label: "One", hint: "First", icon: "users" },
        { href: "/b", label: "Two", hint: "Second", icon: "book" },
        { href: "/c", label: "Three", hint: "Third", icon: "clock" },
      ],
    }));
    expect(tiles).toContain('aria-label="Shortcuts"');
    expect((tiles.match(/<a /g) ?? []).length).toBe(3);
  });
});

describe("the dashboards use the band", () => {
  const read = (f: string) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
  it("the academy overview opens with it and lists today's classes", () => {
    const src = read("src/app/[locale]/academy/[slug]/page.tsx");
    expect(src).toContain("<Hero ");
    expect(src).toContain("{hero}");
    expect(src).toContain("Today's classes");
    expect(src).toContain("<QuickTiles");
  });
  it("the platform overview opens with it", () => {
    const src = read("src/app/[locale]/admin/(console)/overview/page.tsx");
    expect(src).toContain("<Hero ");
    expect(src).toContain("{hero}");
    expect(src).toContain("<QuickTiles");
  });
});

describe("the older console pages share the dashboard page frame", () => {
  const read = (f: string) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
  const pages = [
    "courses", "students", "payments", "payments/[id]", "plans", "payment-methods",
    "boards", "boards/[id]", "boards/[id]/levels/[levelId]", "subjects", "subjects/[id]", "resources/[id]",
  ];
  for (const p of pages) {
    it(`${p} uses Page and PageHead, not its own narrow wrapper`, () => {
      const src = read(`src/app/[locale]/admin/(console)/${p}/page.tsx`);
      expect(src).toContain("<Page");
      expect(src).toContain("<PageHead");
      expect(src).not.toContain('<main className="mx-auto max-w-');
      expect(src).not.toContain('<h1 className="font-display text-3xl');
      expect(src).not.toContain("<Card");
    });
  }
  it("the notices on those pages are no smaller than body text", () => {
    const ui = read("src/components/admin/ui.tsx");
    expect(ui).toContain('p-3 text-[0.95rem]">{tr(notice)}');
    expect(ui).toContain('p-3 text-[0.95rem] text-danger">{tr(error)}');
  });
});
