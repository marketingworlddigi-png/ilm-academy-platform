import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ClassTimetable, type TimetableLabels, type TimetableRow } from "@/components/class-timetable";

// What a student and a teacher see on the button of each class, at different moments. The raw meeting link is never part of the page.

const MIN = 60_000;
const NOW = Date.parse("2027-03-10T12:00:00Z");
const labels: TimetableLabels = {
  today: "Today", tomorrow: "Tomorrow", live: "Live now", join: "Join class", noLink: "No link yet", pakistan: "Times in Pakistan time", yourZone: "Your time zone: {zone}",
  opensAt: "Opens at {time}", ended: "Class ended", start: "Start class", attendance: "Take attendance",
};
const row = (id: string, startsInMin: number, over: Partial<TimetableRow> = {}): TimetableRow => ({
  id, title: "Lesson", batch_name: "Evening", academy_name: "The Academy", note: null, has_link: true,
  starts_at: new Date(NOW + startsInMin * MIN).toISOString(), ends_at: new Date(NOW + (startsInMin + 30) * MIN).toISOString(), ...over,
});
const render = (rows: TimetableRow[], role: "student" | "teacher" = "student") =>
  renderToStaticMarkup(createElement(ClassTimetable, { rows, tag: "en-GB", several: false, now: NOW, labels, role, joinBase: "/join" }));

describe("a student's button", () => {
  it("is a link through the join page while the class is open, and opens a new tab", () => {
    const html = render([row("aaa", 5)]);
    expect(html).toContain('href="/join/aaa"');
    expect(html).toContain("Join class");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("is open from ten minutes before", () => {
    expect(render([row("aaa", 10)])).toContain('href="/join/aaa"');
    expect(render([row("aaa", 11)])).not.toContain('href="/join/aaa"');
  });

  it("is open while the class is running", () => {
    expect(render([row("aaa", -10)])).toContain('href="/join/aaa"');
  });

  it("waits, and says when it opens, before the window", () => {
    const html = render([row("aaa", 120)]);
    expect(html).toContain("disabled");
    expect(html).toMatch(/Opens at \d{1,2}:\d{2}/);
    expect(html).not.toContain("/join/aaa");
    expect(html).not.toContain("Join class");
  });

  it("turns into 'Class ended' once the class is over", () => {
    const html = render([row("aaa", -60)]);
    expect(html).toContain("Class ended");
    expect(html).not.toContain("/join/aaa");
  });

  it("says there is no link when the batch and the class have none", () => {
    const html = render([row("aaa", 5, { has_link: false })]);
    expect(html).toContain("No link yet");
    expect(html).not.toContain("/join/aaa");
  });

  it("never carries a meeting address in the page", () => {
    expect(render([row("aaa", 5), row("bbb", 120), row("ccc", -60)])).not.toMatch(/https?:\/\//);
  });
});

describe("a teacher's button", () => {
  it("is 'Start class', through the join page, and opens a new tab, from ten minutes before", () => {
    const html = render([row("aaa", 10)], "teacher");
    expect(html).toContain('class="btn btn-primary" href="/join/aaa"');
    expect(html).toContain("Start class");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("stays open while the class is running", () => {
    expect(render([row("aaa", 5)], "teacher")).toContain('href="/join/aaa"');
    expect(render([row("aaa", -10)], "teacher")).toContain('class="btn btn-primary" href="/join/aaa"');
  });

  it("is locked before the window, and says when it opens", () => {
    for (const startsIn of [11, 16, 120, 60 * 24 * 3]) {
      const html = render([row("aaa", startsIn)], "teacher");
      expect(html, String(startsIn)).toContain("disabled");
      expect(html, String(startsIn)).toMatch(/Opens at \d{1,2}:\d{2}/);
      expect(html, String(startsIn)).not.toContain("/join/aaa");
      expect(html, String(startsIn)).not.toContain("Start class");
    }
  });

  it("turns into 'Take attendance' after the class, pointing at the attendance sheet", () => {
    const html = render([row("aaa", -60, { attend_href: "/my-classes/b1/attendance/aaa" })], "teacher");
    expect(html).toContain("Take attendance");
    expect(html).toContain('href="/my-classes/b1/attendance/aaa"');
    expect(html).not.toContain("Start class");
    expect(html).not.toContain("/join/aaa");
  });

  it("says there is no link when there is none", () => {
    const html = render([row("aaa", 5, { has_link: false })], "teacher");
    expect(html).toContain("No link yet");
    expect(html).not.toContain("/join/aaa");
  });
});
