import { describe, expect, it } from "vitest";
import { ACADEMY_ZONE, dayKeyIn, dayLabelIn, groupByDay, nextDayKey, timeIn, usableZone, zoneLabel } from "@/lib/class-times";

const row = (starts_at: string, ends_at = starts_at) => ({ starts_at, ends_at });

describe("usableZone", () => {
  it("keeps a real zone", () => {
    expect(usableZone("America/New_York")).toBe("America/New_York");
    expect(usableZone("Europe/London")).toBe("Europe/London");
  });
  it("falls back to the academy zone for nothing or for a name the browser cannot format", () => {
    expect(usableZone(null)).toBe(ACADEMY_ZONE);
    expect(usableZone(undefined)).toBe(ACADEMY_ZONE);
    expect(usableZone("")).toBe(ACADEMY_ZONE);
    expect(usableZone("Mars/Olympus_Mons")).toBe(ACADEMY_ZONE);
  });
});

describe("dayKeyIn", () => {
  it("puts one instant on different calendar days in different zones", () => {
    // 22:00 UTC on 20 Nov is already 03:00 on 21 Nov in Pakistan and still 17:00 on 20 Nov in New York.
    const iso = "2026-11-20T22:00:00Z";
    expect(dayKeyIn("Asia/Karachi", iso)).toBe("2026-11-21");
    expect(dayKeyIn("America/New_York", iso)).toBe("2026-11-20");
    expect(dayKeyIn("Europe/London", iso)).toBe("2026-11-20");
  });
});

describe("nextDayKey", () => {
  it("adds one calendar day, across month and year ends and leap days", () => {
    expect(nextDayKey("2026-11-20")).toBe("2026-11-21");
    expect(nextDayKey("2026-11-30")).toBe("2026-12-01");
    expect(nextDayKey("2026-12-31")).toBe("2027-01-01");
    expect(nextDayKey("2028-02-28")).toBe("2028-02-29");
    expect(nextDayKey("2027-02-28")).toBe("2027-03-01");
  });
});

describe("timeIn and dayLabelIn", () => {
  it("shows the same instant on the student's own clock", () => {
    // 13:00 UTC is 6:00 pm in Pakistan (UTC+5) and 8:00 am in New York (UTC-5 in winter).
    expect(timeIn("en-GB", "Asia/Karachi", "2026-11-20T13:00:00Z").replace(/\s/g, "").toLowerCase()).toBe("6:00pm");
    expect(timeIn("en-GB", "America/New_York", "2026-11-20T13:00:00Z").replace(/\s/g, "").toLowerCase()).toBe("8:00am");
  });
  it("names the day in the zone, not in UTC", () => {
    expect(dayLabelIn("en-GB", "Asia/Karachi", "2026-11-20T22:00:00Z")).toMatch(/Saturday/);
    expect(dayLabelIn("en-GB", "America/New_York", "2026-11-20T22:00:00Z")).toMatch(/Friday/);
  });
});

describe("zoneLabel", () => {
  it("drops underscores", () => {
    expect(zoneLabel("America/New_York")).toBe("America/New York");
    expect(zoneLabel("America/Argentina/Buenos_Aires")).toBe("America/Argentina/Buenos Aires");
    expect(zoneLabel("Asia/Karachi")).toBe("Asia/Karachi");
  });
});

describe("groupByDay", () => {
  // "Now" is 21 Nov 2026, 02:00 in Pakistan = 20 Nov 21:00 UTC = 20 Nov 16:00 in New York.
  const now = Date.parse("2026-11-20T21:00:00Z");
  const rows = [
    row("2026-11-20T23:00:00Z"), // 21 Nov 04:00 PKT, 20 Nov 18:00 NY
    row("2026-11-21T13:00:00Z"), // 21 Nov 18:00 PKT, 21 Nov 08:00 NY
    row("2026-11-22T13:00:00Z"), // 22 Nov 18:00 PKT, 22 Nov 08:00 NY
    row("2026-11-25T13:00:00Z"),
  ];

  it("marks today, tomorrow and later in Pakistan time", () => {
    const g = groupByDay(rows, "Asia/Karachi", now);
    expect(g.map((x) => [x.key, x.when, x.items.length])).toEqual([
      ["2026-11-21", "today", 2],
      ["2026-11-22", "tomorrow", 1],
      ["2026-11-25", "later", 1],
    ]);
  });

  it("regroups the same classes for a student in New York, where it is still the 20th", () => {
    const g = groupByDay(rows, "America/New_York", now);
    expect(g.map((x) => [x.key, x.when, x.items.length])).toEqual([
      ["2026-11-20", "today", 1],
      ["2026-11-21", "tomorrow", 1],
      ["2026-11-22", "later", 1],
      ["2026-11-25", "later", 1],
    ]);
  });

  it("keeps the order it was given and never drops a class", () => {
    const g = groupByDay(rows, "Europe/London", now);
    expect(g.flatMap((x) => x.items)).toEqual(rows);
  });

  it("treats the day after a clock change as tomorrow even though the day has 25 hours", () => {
    // New York ends daylight saving on Sunday 1 Nov 2026 (a 25 hour day). Saturday evening there: 31 Oct 20:00 EDT = 01 Nov 00:00 UTC.
    const sat = Date.parse("2026-11-01T00:00:00Z");
    const g = groupByDay([row("2026-11-02T15:00:00Z")], "America/New_York", sat);
    expect(g[0].key).toBe("2026-11-02");
    expect(g[0].when).toBe("later");
    const sun = groupByDay([row("2026-11-01T15:00:00Z")], "America/New_York", sat);
    expect(sun[0].key).toBe("2026-11-01");
    expect(sun[0].when).toBe("tomorrow");
  });

  it("returns nothing for no classes", () => {
    expect(groupByDay([], "Asia/Karachi", now)).toEqual([]);
  });
});
