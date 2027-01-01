import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { isOneToOne, kindLabel, parseOneToOne, parseWeekdays, whenText } from "@/modules/academy-platform/one-to-one";
import { ENQUIRY_HEADING, parseRequest } from "@/modules/academy-platform/engagement-labels";
import { WEEKDAYS } from "@/modules/academy-platform/format";
import { CourseClasses } from "@/components/course-classes";
import { ClassesView } from "@/components/student/classes-view";
import { getT } from "@/lib/i18n/t";

const src = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const t = getT("en-pk");

const COURSE = "11111111-1111-4111-8111-111111111111";
const TEACHER = "22222222-2222-4222-8222-222222222222";
const good = { course_id: COURSE, teacher_id: TEACHER, start_time: "17:00", minutes: "30", from: "2027-01-04", weeks: "12", join_url: "" };

describe("one-to-one helpers", () => {
  it("labels a batch by its kind and treats a missing kind as a group", () => {
    expect(kindLabel("one_to_one")).toBe("One-to-one");
    expect(kindLabel("group")).toBe("Group");
    expect(kindLabel(undefined)).toBe("Group");
    expect(kindLabel(null)).toBe("Group");
    expect(isOneToOne("one_to_one")).toBe(true);
    expect(isOneToOne("group")).toBe(false);
    expect(isOneToOne(undefined)).toBe(false);
  });

  it("keeps only real days of the week, once each, in order", () => {
    expect(parseWeekdays(["4", "1", "4", "9", "0", "x", "7"])).toEqual([1, 4, 7]);
    expect(parseWeekdays([])).toEqual([]);
  });

  it("reads a good form", () => {
    const r = parseOneToOne(good, ["1", "4"]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.weekdays).toEqual([1, 4]);
      expect(r.data.minutes).toBe(30);
      expect(r.data.weeks).toBe(12);
      expect(r.data.join_url).toBeNull();
    }
  });

  it("keeps an https class link and refuses any other", () => {
    const ok = parseOneToOne({ ...good, join_url: "https://meet.example.com/abc" }, ["2"]);
    expect(ok.ok && ok.data.join_url).toBe("https://meet.example.com/abc");
    const bad = parseOneToOne({ ...good, join_url: "http://meet.example.com/abc" }, ["2"]);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.message).toMatch(/https/);
  });

  it("says what is wrong in a sentence", () => {
    const none = parseOneToOne(good, []);
    expect(none).toEqual({ ok: false, message: "Choose at least one day of the week." });
    const noCourse = parseOneToOne({ ...good, course_id: "" }, ["1"]);
    expect(noCourse).toEqual({ ok: false, message: "Choose a course" });
    const noTeacher = parseOneToOne({ ...good, teacher_id: "nope" }, ["1"]);
    expect(noTeacher).toEqual({ ok: false, message: "Choose a teacher" });
    const time = parseOneToOne({ ...good, start_time: "" }, ["1"]);
    expect(time.ok).toBe(false);
    const short = parseOneToOne({ ...good, minutes: "5" }, ["1"]);
    expect(short.ok).toBe(false);
    const weeks = parseOneToOne({ ...good, weeks: "60" }, ["1"]);
    expect(weeks).toEqual({ ok: false, message: "Choose 1 to 52 weeks" });
  });

  it("writes the days and time for the confirmation", () => {
    expect(whenText([1], "17:00", WEEKDAYS)).toBe("Monday at 17:00");
    expect(whenText([1, 4], "17:00", WEEKDAYS)).toBe("Monday and Thursday at 17:00");
    expect(whenText([1, 3, 5], "09:30", WEEKDAYS)).toBe("Monday, Wednesday and Friday at 09:30");
  });
});

describe("a request that asks for one-to-one", () => {
  it("is read back as the one-to-one format", () => {
    const d = parseRequest(`${ENQUIRY_HEADING.trial}\nLearner: Myself, age 30\nWants: Norani Qaida, One-to-one\nDays: Monday, Thursday\nTimes: Evening`);
    expect(d?.format).toBe("One-to-one");
    expect(d?.course).toBe("Norani Qaida");
  });

  it("is a group when that is what they chose, and nothing when they were not sure", () => {
    expect(parseRequest(`${ENQUIRY_HEADING.enroll}\nWants: Norani Qaida, Small group (up to 4)`)?.format).toBe("Small group (up to 4)");
    expect(parseRequest(`${ENQUIRY_HEADING.enroll}\nWants: Not sure yet`)?.format).toBeNull();
    expect(parseRequest("How much is a month?")).toBeNull();
  });
});

describe("where a one-to-one class shows", () => {
  it("tags the class on the student's course card", () => {
    const rows = [{ batch_id: "b1", batch_name: "Evening Class", course_title: null, teacher_name: "Ustadh One", next_class: null, batch_kind: "one_to_one" }];
    const html = renderToStaticMarkup(createElement(CourseClasses, { rows, tell: false, locale: "en-pk", tag: "en-PK", t }));
    expect(html).toContain("One-to-one");
    const group = renderToStaticMarkup(createElement(CourseClasses, { rows: [{ ...rows[0], batch_kind: "group" }], tell: false, locale: "en-pk", tag: "en-PK", t }));
    expect(group).not.toContain("One-to-one");
    const before72 = renderToStaticMarkup(createElement(CourseClasses, { rows: [{ ...rows[0], batch_kind: undefined }], tell: false, locale: "en-pk", tag: "en-PK", t }));
    expect(before72).not.toContain("One-to-one");
  });

  it("tags the class on the student's Classes page", () => {
    const render = (kind: string | undefined) => renderToStaticMarkup(createElement(ClassesView, {
      t, tag: "en-PK", now: Date.parse("2027-01-04T06:00:00Z"), joinBase: "/join", several: false, rows: [], attendance: [], unplaced: [],
      batches: [{ batch_id: "b1", batch_name: "Evening Class", academy_name: "Example Academy", course_title: "Norani Qaida", teacher_name: "Ustadh One", next_class: null, batch_kind: kind }],
    } as Parameters<typeof ClassesView>[0]));
    expect(render("one_to_one")).toContain("One-to-one");
    expect(render("group")).not.toContain("One-to-one");
    expect(render(undefined)).not.toContain("One-to-one");
  });
});

describe("one-to-one wiring", () => {
  it("the setup action calls the database function and covers the missing migration", () => {
    const a = src("src/app/[locale]/student-placement-actions.ts");
    expect(a).toContain("export async function setupOneToOne");
    expect(a).toContain('"setup_one_to_one"');
    expect(a).toContain("parseOneToOne(");
    expect(a).toContain("NEEDS_72");
  });

  it("the student's Classes page offers the setup form and marks one-to-one batches", () => {
    const p = src("src/app/[locale]/academy/[slug]/students/[student]/classes/page.tsx");
    expect(p).toContain('id="one-to-one"');
    expect(p).toContain("setupOneToOne");
    expect(p).toContain("isOneToOne(");
    // A one-to-one class is never offered as a batch to move someone into.
    expect(p).toMatch(/openBatches[\s\S]{0,400}isOneToOne/);
  });

  it("the Classes list shows who is waiting for a class", () => {
    const p = src("src/app/[locale]/academy/[slug]/classes/page.tsx");
    expect(p).toContain("getWaitingForClass");
    expect(p).toContain("Waiting for a class");
    expect(p).toContain("ONE_TO_ONE_LABEL");
  });

  it("a class of one has no limit or auto-fill on the batch form", () => {
    const f = src("src/app/[locale]/academy/[slug]/classes/batch-form.tsx");
    expect(f).toContain('batch?.kind === "one_to_one"');
    expect(f).toContain("autoFill && !solo");
  });

  it("the teacher sees who the one-to-one class is with", () => {
    const p = src("src/app/[locale]/my-classes/page.tsx");
    expect(p).toContain("One-to-one with");
    expect(p).toContain("isOneToOne(");
  });

  it("the request inbox tags a one-to-one request", () => {
    const p = src("src/app/[locale]/academy/[slug]/enquiries/page.tsx");
    expect(p).toContain("formatPill");
    expect(p).toContain("parseRequest(");
  });

  it("batches still load when the database has no kind column yet", () => {
    const c = src("src/modules/academy-platform/classroom.ts");
    expect(c).toContain("BATCH_COLS_BEFORE_72");
    expect(c).toContain("BATCH_COLS_BEFORE_50");
    expect(c).toMatch(/kind: b\.kind === "one_to_one" \? "one_to_one" : "group"/);
  });
});
