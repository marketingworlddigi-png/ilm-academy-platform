import { describe, expect, it } from "vitest";
import {
  classIsOver, joinHref, joinPhase, joinState, opensAt, STUDENT_OPENS_BEFORE_MIN, teacherStartIsMain, TEACHER_HIGHLIGHT_BEFORE_MIN,
} from "@/lib/class-window";

const MIN = 60_000;
const START = Date.parse("2027-03-10T16:00:00Z");
const END = START + 30 * MIN;
const at = (minutesFromStart: number) => START + minutesFromStart * MIN;

describe("the two windows", () => {
  it("a student's button opens 10 minutes before the start and the teacher's Start is highlighted from 15", () => {
    expect(STUDENT_OPENS_BEFORE_MIN).toBe(10);
    expect(TEACHER_HIGHLIGHT_BEFORE_MIN).toBe(15);
  });
});

describe("joinPhase (students)", () => {
  it("is early until ten minutes before the start", () => {
    expect(joinPhase(at(-60), START, END)).toBe("early");
    expect(joinPhase(at(-10) - 1, START, END)).toBe("early");
  });

  it("is open from ten minutes before until the class ends, end included", () => {
    expect(joinPhase(at(-10), START, END)).toBe("open");
    expect(joinPhase(at(-1), START, END)).toBe("open");
    expect(joinPhase(at(0), START, END)).toBe("open");
    expect(joinPhase(at(15), START, END)).toBe("open");
    expect(joinPhase(END, START, END)).toBe("open");
  });

  it("is ended the moment the class is over", () => {
    expect(joinPhase(END + 1, START, END)).toBe("ended");
    expect(joinPhase(at(600), START, END)).toBe("ended");
  });

  it("takes dates as text or numbers, and reads a bad date as open rather than locking anyone out", () => {
    expect(joinPhase(at(-5), new Date(START).toISOString(), new Date(END).toISOString())).toBe("open");
    expect(joinPhase(at(-5), "not a date", "also not")).toBe("open");
  });

  it("can be asked for a different window", () => {
    expect(joinPhase(at(-20), START, END, 30)).toBe("open");
    expect(joinPhase(at(-20), START, END, 5)).toBe("early");
  });
});

describe("opensAt", () => {
  it("is ten minutes before the start", () => {
    expect(opensAt(START)).toBe(at(-10));
    expect(opensAt(new Date(START).toISOString())).toBe(at(-10));
    expect(opensAt(START, 30)).toBe(at(-30));
  });
});

describe("teacherStartIsMain", () => {
  it("is the main button from fifteen minutes before until the class ends", () => {
    expect(teacherStartIsMain(at(-60), START, END)).toBe(false);
    expect(teacherStartIsMain(at(-15) - 1, START, END)).toBe(false);
    expect(teacherStartIsMain(at(-15), START, END)).toBe(true);
    expect(teacherStartIsMain(at(10), START, END)).toBe(true);
    expect(teacherStartIsMain(END, START, END)).toBe(true);
    expect(teacherStartIsMain(END + 1, START, END)).toBe(false);
  });

  it("reads a bad date as main rather than hiding the button", () => {
    expect(teacherStartIsMain(at(0), "nope", "nope")).toBe(true);
  });
});

describe("classIsOver", () => {
  it("is true only after the end", () => {
    expect(classIsOver(END, END)).toBe(false);
    expect(classIsOver(END + 1, END)).toBe(true);
    expect(classIsOver(at(-100), END)).toBe(false);
    expect(classIsOver(at(500), "not a date")).toBe(false);
  });
});

describe("joinHref", () => {
  it("puts the class id after the join address of either site mode", () => {
    expect(joinHref("/join", "abc")).toBe("/join/abc");
    expect(joinHref("/en-pk/join", "abc")).toBe("/en-pk/join/abc");
  });
});

describe("joinState: the same rule as class_join in migration 68", () => {
  const base = { startsAt: START, endsAt: END, status: "scheduled", link: "https://meet.example.com/a", host: false };

  it("a student: early, open, ended", () => {
    expect(joinState({ ...base, now: at(-60) })).toBe("early");
    expect(joinState({ ...base, now: at(-10) })).toBe("open");
    expect(joinState({ ...base, now: at(10) })).toBe("open");
    expect(joinState({ ...base, now: END + 1 })).toBe("ended");
  });

  it("a host is never held back by the clock", () => {
    for (const now of [at(-600), at(0), at(600)]) expect(joinState({ ...base, host: true, now }), String(now)).toBe("open");
  });

  it("a cancelled class never opens, for anyone", () => {
    for (const host of [false, true]) expect(joinState({ ...base, host, status: "cancelled", now: at(0) })).toBe("cancelled");
  });

  it("with no link there is nothing to open, for a student inside the window and for a host any time", () => {
    expect(joinState({ ...base, link: null, now: at(0) })).toBe("no_link");
    expect(joinState({ ...base, link: null, host: true, now: at(-600) })).toBe("no_link");
  });

  it("a student outside the window hears about the clock before the missing link", () => {
    expect(joinState({ ...base, link: null, now: at(-60) })).toBe("early");
    expect(joinState({ ...base, link: null, now: at(600) })).toBe("ended");
  });
});
