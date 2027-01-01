import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ClassesView, overallAttendance } from "@/components/student/classes-view";
import { getT } from "@/lib/i18n/t";

const t = getT("en-pk");
const NOW = Date.parse("2027-01-04T06:00:00Z");
const hour = 3600_000;

function cls(id: string, offsetHours: number) {
  const start = new Date(NOW + offsetHours * hour);
  return {
    id, title: "Lesson " + id, batch_name: "Evening Batch", academy_name: "Example Academy", note: null, has_link: true,
    starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 30 * 60_000).toISOString(),
  };
}
const att = (over: Partial<Record<string, number | string | null>> = {}) => ({
  batch_id: "b1", batch_name: "Evening Batch", course_title: null, teacher_name: null, next_class: null, held: 4, present: 3, late: 1, absent: 0, excused: 0, percent: 100, ...over,
});

function render(props: Partial<Parameters<typeof ClassesView>[0]> = {}) {
  return renderToStaticMarkup(createElement(ClassesView, {
    t, tag: "en-PK", now: NOW, joinBase: "/join", several: false,
    rows: [], batches: [], attendance: [], unplaced: [], ...props,
  } as Parameters<typeof ClassesView>[0]));
}

describe("student Classes view", () => {
  it("shows the four figures and a calm empty state when nothing is scheduled", () => {
    const html = render();
    for (const label of ["Classes this week", "Classes to come", "My batches", "Attendance"]) expect(html).toContain(label);
    expect(html).toContain("No classes scheduled");
    expect(html).toContain("Not in a batch yet");
  });

  it("counts this week's classes separately from all classes to come", () => {
    const html = render({ rows: [cls("a", 2), cls("b", 30), cls("c", 24 * 10)] });
    expect(html).toMatch(/Classes this week<\/span>[\s\S]*?>2</);
    expect(html).toMatch(/Classes to come<\/span>[\s\S]*?>3</);
  });

  it("folds later days behind a button and marks the next class", () => {
    const rows = [0, 1, 2, 3, 4, 5].map((d, i) => cls(String(i), 1 + d * 24));
    const html = render({ rows });
    expect(html).toContain("Next class");
    expect(html).toMatch(/Show later classes \(\d+\)/);
  });

  it("names the teacher, or says it is to be confirmed", () => {
    const html = render({ batches: [
      { batch_id: "b1", batch_name: "Evening Batch", course_title: "Example Course", teacher_name: "Ustadh One", next_class: "2027-01-05T06:00:00Z", academy_name: "Example Academy" },
      { batch_id: "b2", batch_name: "Morning Batch", course_title: null, teacher_name: null, next_class: null, academy_name: "Example Academy" },
    ] });
    expect(html).toContain("Teacher: Ustadh One");
    expect(html).toContain("Teacher to be confirmed");
    expect(html).toContain("Class scheduled");
    expect(html).toContain("No class scheduled yet");
  });

  it("says in the gold notice when an enrolled course has no batch", () => {
    const html = render({ unplaced: ["Example Course"] });
    expect(html).toContain("You are enrolled in Example Course, but you are not in a batch yet");
  });

  it("draws attendance with the counts, and shows the academy name only when there are several", () => {
    const groups = [{ academy_id: "x", academy_name: "Example Academy", rows: [att()] }];
    expect(render({ attendance: groups })).not.toContain("<h3");
    const many = render({ attendance: groups, several: true });
    expect(many).toContain("<h3");
    expect(many).toContain("Example Academy");
    expect(many).toContain("role=\"progressbar\"");
  });

  it("averages attendance by classes held and stays blank before any class was held", () => {
    expect(overallAttendance([])).toBeNull();
    expect(overallAttendance([{ academy_id: "x", academy_name: "A", rows: [att({ held: 0, percent: null })] }])).toBeNull();
    expect(overallAttendance([{ academy_id: "x", academy_name: "A", rows: [att({ held: 3, percent: 100 }), att({ batch_id: "b2", held: 1, percent: 0 })] }])).toBe(75);
    expect(render({ attendance: [{ academy_id: "x", academy_name: "A", rows: [att({ held: 0, percent: null })] }] })).toContain("No classes held yet");
  });
});
