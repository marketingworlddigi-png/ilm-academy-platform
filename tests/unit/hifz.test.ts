import { describe, expect, it } from "vitest";
import { HIFZ_KINDS, groupByDay, shiftDay, summarize, type HifzEntry } from "@/modules/academy-platform/hifz-labels";

// The small sums behind the Hifz diary: grouping by day, the 30-day summary, and moving a day key.

const e = (id: string, entry_date: string, kind: HifzEntry["kind"], over: Partial<HifzEntry> = {}): HifzEntry => ({
  id, entry_date, kind, portion: "Surah Al-Baqarah 1 to 20", lines: 10, quality: "good", mistakes: null, note: null, ...over,
});

describe("shiftDay", () => {
  it("moves by whole days across month and year ends", () => {
    expect(shiftDay("2026-11-20", 1)).toBe("2026-11-21");
    expect(shiftDay("2026-11-30", 1)).toBe("2026-12-01");
    expect(shiftDay("2026-01-01", -1)).toBe("2025-12-31");
    expect(shiftDay("2024-03-01", -1)).toBe("2024-02-29");
  });
  it("is not moved by daylight saving", () => {
    expect(shiftDay("2026-03-29", 1)).toBe("2026-03-30");
    expect(shiftDay("2026-10-25", 1)).toBe("2026-10-26");
    expect(shiftDay("2026-11-20", 0)).toBe("2026-11-20");
  });
});

describe("groupByDay", () => {
  it("puts the newest day first and orders each day sabaq, sabqi, manzil", () => {
    const days = groupByDay([e("1", "2026-11-18", "manzil"), e("2", "2026-11-19", "manzil"), e("3", "2026-11-19", "sabaq"), e("4", "2026-11-19", "sabqi"), e("5", "2026-11-18", "sabaq")]);
    expect(days.map((d) => d.date)).toEqual(["2026-11-19", "2026-11-18"]);
    expect(days[0].entries.map((x) => x.kind)).toEqual([...HIFZ_KINDS]);
    expect(days[1].entries.map((x) => x.kind)).toEqual(["sabaq", "manzil"]);
  });
  it("returns nothing for no entries and does not change its input", () => {
    expect(groupByDay([])).toEqual([]);
    const input = [e("1", "2026-11-18", "manzil"), e("2", "2026-11-18", "sabaq")];
    groupByDay(input);
    expect(input.map((x) => x.id)).toEqual(["1", "2"]);
  });
});

describe("summarize", () => {
  const today = "2026-11-20";
  it("counts the last 30 days, today and the 29 before, and no more", () => {
    const rows = [
      e("a", "2026-11-20", "sabaq", { lines: 5 }),
      e("b", "2026-10-22", "sabaq", { lines: 7 }), // 29 days before today: counted
      e("c", "2026-10-21", "sabaq", { lines: 100 }), // 30 days before: not counted
    ];
    const s = summarize(rows, today);
    expect(s.days).toBe(2);
    expect(s.sabaqLines).toBe(12);
  });
  it("counts a day once however many parts were recorded, and only sabaq lines as new lines", () => {
    const s = summarize([e("a", "2026-11-19", "sabaq", { lines: 4 }), e("b", "2026-11-19", "sabqi", { lines: 20 }), e("c", "2026-11-19", "manzil", { lines: 40 })], today);
    expect(s.days).toBe(1);
    expect(s.sabaqLines).toBe(4);
  });
  it("counts weak entries in the window and ignores entries with no line count", () => {
    const s = summarize([e("a", "2026-11-19", "sabaq", { lines: null, quality: "weak" }), e("b", "2026-11-18", "manzil", { quality: "weak" }), e("c", "2026-08-01", "sabaq", { quality: "weak" })], today);
    expect(s.weak).toBe(2);
    expect(s.sabaqLines).toBe(0);
  });
  it("reports the latest sabaq day even when it is older than 30 days, and nothing for an empty diary", () => {
    expect(summarize([e("a", "2026-08-01", "sabaq"), e("b", "2026-09-01", "sabaq"), e("c", "2026-11-01", "manzil")], today).lastSabaq).toBe("2026-09-01");
    expect(summarize([], today)).toEqual({ days: 0, sabaqLines: 0, weak: 0, lastSabaq: null });
  });
  it("ignores entries dated after today", () => {
    expect(summarize([e("a", "2026-11-25", "sabaq", { lines: 9 })], today).days).toBe(0);
  });
});
