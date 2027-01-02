import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { overlappingIds } from "@/lib/class-overlap";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { ClassTimetable, type TimetableLabels, type TimetableRow } from "@/components/class-timetable";

const row = (id: string, start: string, end: string) => ({ id, starts_at: `2030-03-05T${start}:00Z`, ends_at: `2030-03-05T${end}:00Z` });

describe("which classes overlap another class in the same list", () => {
  it("finds nothing in a timetable with no overlap, including back-to-back classes", () => {
    expect([...overlappingIds([row("a", "12:00", "12:30"), row("b", "12:30", "13:00"), row("c", "14:00", "14:30")])]).toEqual([]);
    expect([...overlappingIds([])]).toEqual([]);
  });

  it("marks both classes of a pair, whatever order they come in", () => {
    expect([...overlappingIds([row("late", "12:20", "12:50"), row("early", "12:00", "12:30")])].sort()).toEqual(["early", "late"]);
  });

  it("marks a long class and every class inside it, but not a class after it", () => {
    const ids = overlappingIds([row("long", "12:00", "15:00"), row("in1", "12:30", "13:00"), row("in2", "14:00", "14:30"), row("after", "15:00", "15:30")]);
    expect([...ids].sort()).toEqual(["in1", "in2", "long"]);
  });

  it("ignores rows whose times cannot be read instead of failing", () => {
    expect([...overlappingIds([{ id: "x", starts_at: "not a time", ends_at: "2030-03-05T12:30:00Z" }, row("a", "12:00", "12:30")])]).toEqual([]);
  });
});

describe("the message shown when a teacher is double booked", () => {
  it("passes the database's sentence through, because it names the class and the time", () => {
    const sentence = 'Aisha already has "Evening Qaida" on Tuesday 5 March from 5:00 pm to 5:30 pm. A teacher cannot take two classes at the same time.';
    expect(platformErrorMessage({ code: "23P01", message: sentence })).toBe(sentence);
  });

  it("still says something useful when the sentence is missing", () => {
    expect(platformErrorMessage({ code: "23P01", message: "" })).toMatch(/teacher already has a class/i);
  });
});

describe("the overlap tag on a teacher's timetable", () => {
  const labels: TimetableLabels = {
    today: "Today", tomorrow: "Tomorrow", live: "Live now", join: "Join class", noLink: "No link yet", pakistan: "Times are shown in Pakistan time.",
    yourZone: "Times are shown in your time zone: {zone}.", opensAt: "Opens at {time}", ended: "Class ended", overlaps: "Overlaps another class",
  };
  const rows: TimetableRow[] = ["a", "b", "c"].map((id, i) => ({
    id, title: `Class ${id}`, batch_name: `Batch ${id}`, academy_name: "Preview Academy", note: null, has_link: true,
    starts_at: i < 2 ? "2030-03-05T12:00:00Z" : "2030-03-05T15:00:00Z", ends_at: i < 2 ? "2030-03-05T12:30:00Z" : "2030-03-05T15:30:00Z",
  }));
  const draw = (role: "teacher" | "student", l: TimetableLabels) =>
    renderToStaticMarkup(createElement(ClassTimetable, { rows, tag: "en-PK", several: false, now: Date.parse("2030-03-01T00:00:00Z"), labels: l, role, joinBase: "/join" }));

  it("appears on the two classes that overlap and not on the third", () => {
    const html = draw("teacher", labels);
    expect(html.split("Overlaps another class").length - 1).toBe(2);
  });

  it("is not drawn for students, or when the page did not ask for it", () => {
    expect(draw("student", labels)).not.toContain("Overlaps another class");
    expect(draw("teacher", { ...labels, overlaps: undefined })).not.toContain("Overlaps another class");
  });
});
