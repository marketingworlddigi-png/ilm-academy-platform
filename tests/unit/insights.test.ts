import { describe, expect, it } from "vitest";
import { changeText, hoursText, niceMax, percent, plural, sumOf, windowRate, type InsightWeek } from "@/modules/academy-platform/insights-labels";

const week = (over: Partial<InsightWeek> = {}): InsightWeek => ({ week: "2026-11-09", students: 0, enrolments: 0, applications: 0, questions: 0, marked: 0, present: 0, ...over });
const rs = (n: number) => `Rs ${n}`;

describe("percent", () => {
  it("rounds to a whole number", () => {
    expect(percent(1, 3)).toBe(33);
    expect(percent(2, 3)).toBe(67);
    expect(percent(5, 5)).toBe(100);
  });
  it("is null when there is nothing to divide", () => {
    expect(percent(0, 0)).toBeNull();
    expect(percent(3, 0)).toBeNull();
  });
});

describe("windowRate", () => {
  const weeks = [week({ marked: 10, present: 5 }), week({ marked: 10, present: 9 }), week({ marked: 0, present: 0 }), week({ marked: 10, present: 10 })];
  it("adds the marks of the weeks in the window", () => {
    expect(windowRate(weeks, 0, 2)).toEqual({ rate: 70, marked: 20 });
    expect(windowRate(weeks, 2, 4)).toEqual({ rate: 100, marked: 10 });
  });
  it("has no rate when nothing was marked", () => {
    expect(windowRate(weeks, 2, 3)).toEqual({ rate: null, marked: 0 });
  });
  it("copes with a window that starts before the first week", () => {
    expect(windowRate(weeks, -4, 2)).toEqual({ rate: 70, marked: 20 });
    expect(windowRate(weeks, -4, 0)).toEqual({ rate: null, marked: 0 });
  });
});

describe("sumOf", () => {
  const weeks = [week({ enrolments: 2 }), week({ enrolments: 3 }), week({ enrolments: 4 })];
  it("sums one column, optionally from a week onward", () => {
    expect(sumOf(weeks, "enrolments")).toBe(9);
    expect(sumOf(weeks, "enrolments", 1)).toBe(7);
    expect(sumOf(weeks, "applications")).toBe(0);
  });
});

describe("niceMax", () => {
  it("gives small scales an even top so the middle line is a whole number", () => {
    expect(niceMax(1)).toBe(2);
    expect(niceMax(3)).toBe(4);
    expect(niceMax(7)).toBe(8);
    expect(niceMax(10)).toBe(10);
  });
  it("rounds larger peaks up to a tidy number", () => {
    expect(niceMax(11)).toBe(12);
    expect(niceMax(37)).toBe(40);
    expect(niceMax(100)).toBe(100);
    expect(niceMax(101)).toBe(120);
    expect(niceMax(4300)).toBe(5000);
  });
  it("is never below the peak", () => {
    for (const peak of [1, 2, 9, 10, 11, 13, 29, 51, 99, 101, 640, 999, 12_345]) expect(niceMax(peak)).toBeGreaterThanOrEqual(peak);
  });
  it("has a default for an empty chart", () => {
    expect(niceMax(0)).toBe(4);
    expect(niceMax(Number.NaN)).toBe(4);
  });
});

describe("changeText", () => {
  it("says when there is nothing to compare", () => {
    expect(changeText(0, 0, rs)).toBe("Nothing collected in the last 60 days");
    expect(changeText(500, 0, rs)).toBe("Nothing was collected in the 30 days before");
  });
  it("names the difference in words", () => {
    expect(changeText(800, 500, rs)).toBe("Rs 300 more than the 30 days before");
    expect(changeText(200, 500, rs)).toBe("Rs 300 less than the 30 days before");
    expect(changeText(500, 500, rs)).toBe("The same as the 30 days before");
    expect(changeText(0, 500, rs)).toBe("Rs 500 less than the 30 days before");
  });
});

describe("hoursText", () => {
  it("handles no data", () => {
    expect(hoursText(null)).toBe("No decisions yet");
    expect(hoursText(Number.NaN)).toBe("No decisions yet");
  });
  it("uses hours, then days", () => {
    expect(hoursText(0.4)).toBe("Under an hour");
    expect(hoursText(1)).toBe("1 hour");
    expect(hoursText(5.2)).toBe("5 hours");
    expect(hoursText(24)).toBe("1 day");
    expect(hoursText(30)).toBe("1 day 6 hours");
    expect(hoursText(49)).toBe("2 days 1 hour");
    expect(hoursText(80)).toBe("3 days");
  });
});

describe("plural", () => {
  it("puts the number first and picks the word", () => {
    expect(plural(1, "student", "students")).toBe("1 student");
    expect(plural(0, "student", "students")).toBe("0 students");
    expect(plural(1200, "student", "students")).toBe("1,200 students");
  });
});
