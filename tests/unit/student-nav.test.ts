import { describe, expect, it } from "vitest";
import { studentNav } from "@/modules/academy-platform/student-nav";
import { chromeHidden } from "@/components/dash/chrome-gate";

const base = {
  path: (p: string) => p, say: (en: string) => en, inAcademy: true, unread: 0,
  has: { hifz: false, recitation: false, library: false, review: false, referral: false },
};
const labels = (items: { label: string }[]) => items.map((i) => i.label);

describe("the student's side menu", () => {
  it("always starts with My learning and ends with Notifications", () => {
    const items = studentNav(base);
    expect(items[0]).toMatchObject({ href: "/learn", label: "My learning", exact: true });
    expect(items[items.length - 1]).toMatchObject({ href: "/learn/notifications", label: "Notifications" });
  });

  it("offers classes, fees and report cards only to someone who studies at an academy", () => {
    expect(labels(studentNav(base))).toEqual(["My learning", "My classes", "My fees", "My report cards", "Notifications"]);
    expect(labels(studentNav({ ...base, inAcademy: false }))).toEqual(["My learning", "Notifications"]);
  });

  it("shows the diary, recitation, library, referral and review links only when they have something on them", () => {
    const all = studentNav({ ...base, has: { hifz: true, recitation: true, library: true, review: true, referral: true } });
    expect(labels(all)).toEqual([
      "My learning", "My classes", "My fees", "My report cards", "Hifz diary", "My recitations", "My library", "Refer a family", "Review my academy", "Notifications",
    ]);
    expect(labels(studentNav({ ...base, has: { ...base.has, library: true } }))).toContain("My library");
    expect(labels(studentNav(base))).not.toContain("My library");
  });

  it("puts the unread count on Notifications and nothing when there is none", () => {
    expect(studentNav({ ...base, unread: 4 }).at(-1)?.badge).toBe(4);
    expect(studentNav({ ...base, unread: 0 }).at(-1)?.badge).toBeUndefined();
  });

  it("uses the address function for every link and the translator for every label", () => {
    const items = studentNav({ ...base, path: (p) => `/en-pk${p}`, say: (en) => `[${en}]` });
    expect(items.every((i) => i.href.startsWith("/en-pk/learn") && i.label.startsWith("["))).toBe(true);
  });
});

describe("the public header and footer", () => {
  it("are left off the student's area and the teacher's classes, which bring their own menu", () => {
    for (const p of ["/learn", "/learn/classes", "/en-pk/learn/fees", "/my-classes", "/en-pk/my-classes/abc/attendance/def"]) expect(chromeHidden(p)).toBe(true);
  });

  it("stay on the pages that do not", () => {
    for (const p of ["/", "/courses", "/login", "/account", "/en-pk/courses/x/y/lessons/z", "/learnmore"]) expect(chromeHidden(p)).toBe(false);
  });
});
