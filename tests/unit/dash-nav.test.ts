import { describe, expect, it } from "vitest";
import { academyNav, mainNav } from "@/modules/academy-platform/nav";
import type { Access } from "@/modules/academy-platform/data";

const path = (p: string) => `/academy/al-hikma${p}`;
const counts = {};
const full: Access = { full: true, scopes: [], title: null };
const helper = (...scopes: Access["scopes"]): Access => ({ full: false, scopes, title: "Helper" });
const labels = (access: Access, house = true) => academyNav({ access, house, path, counts }).map((i) => i.label);

describe("academy dashboard menu", () => {
  it("groups every item into one contiguous run per group, in the planned order", () => {
    const items = academyNav({ access: full, house: false, path, counts });
    const order: string[] = [];
    for (const i of items) {
      expect(i.group).toBeTruthy();
      if (order[order.length - 1] !== i.group) order.push(i.group!);
    }
    expect(order).toEqual(["Today", "People", "Teaching", "Money", "Website", "Account"]);
  });

  it("shows the owner and full administrators everything, with Billing only for a partner academy", () => {
    const own = labels(full, true);
    expect(own).toEqual([
      "Overview", "Requests", "Notifications",
      "Students", "Parents", "Admissions", "Team",
      "Classes", "Courses", "Report cards", "Hifz diary", "Recitations", "Library", "Certificates",
      "Fees", "Insights",
      "Branding", "Reviews", "Share your page", "Web address", "Announcements",
      "How to use", "Settings",
    ]);
    const partner = labels(full, false);
    expect(partner).toContain("Billing");
    expect(partner).toContain("Questions");
    expect(partner).not.toContain("Requests");
    expect(own).not.toContain("Billing");
  });

  it("keeps an accountant to fees", () => {
    expect(labels(helper("fees"))).toEqual(["Overview", "Notifications", "Fees", "How to use"]);
  });

  it("keeps an assistant to students, admissions and classes", () => {
    expect(labels(helper("students", "admissions", "classes"))).toEqual([
      "Overview", "Requests", "Notifications",
      "Students", "Parents", "Admissions",
      "Classes", "Report cards", "Hifz diary", "Recitations", "Library",
      "How to use",
    ]);
  });

  it("gives an announcements-only helper just that page, and never the owner's pages", () => {
    const l = labels(helper("announcements"));
    expect(l).toEqual(["Overview", "Notifications", "Announcements", "How to use"]);
    for (const owner of ["Team", "Courses", "Certificates", "Insights", "Branding", "Reviews", "Share your page", "Web address", "Billing", "Settings"]) {
      expect(l).not.toContain(owner);
    }
  });

  it("carries the badges to the right items", () => {
    const items = academyNav({
      access: full, house: true, path,
      counts: { admissionsNew: 2, requestsWaiting: 3, feesPending: 4, courseWork: 5, unread: 6 },
    });
    const badge = (label: string) => items.find((i) => i.label === label)?.badge;
    expect([badge("Admissions"), badge("Requests"), badge("Fees"), badge("Courses"), badge("Notifications")]).toEqual([2, 3, 4, 5, 6]);
  });
});

describe("main dashboard menu", () => {
  const p = (x: string) => x;
  const house = { slug: "al-hikma", name: "Al Hikma Quran Academy" };
  const names = (academyMode: boolean) => mainNav({ house, academyMode, path: p, counts: {} }).map((i) => i.label);

  it("hides the marketplace tools on the academy's own website", () => {
    const l = names(true);
    for (const gone of ["Boards and levels", "Subjects", "Resources", "Student plans", "Payment methods"]) expect(l).not.toContain(gone);
    for (const kept of ["Al Hikma Quran Academy", "Overview", "Academies", "Academy billing", "Fees, all academies", "Academy plans", "Activity", "Course review", "Students", "Student payments"]) {
      expect(l).toContain(kept);
    }
  });

  it("brings every marketplace tool back when the site runs as the full platform", () => {
    const l = names(false);
    for (const back of ["Boards and levels", "Subjects", "Resources", "Student plans", "Payment methods"]) expect(l).toContain(back);
  });

  it("keeps the groups contiguous in both modes", () => {
    for (const mode of [true, false]) {
      const seen: string[] = [];
      for (const i of mainNav({ house, academyMode: mode, path: p, counts: {} })) {
        if (seen[seen.length - 1] !== i.group) seen.push(i.group!);
      }
      expect(new Set(seen).size).toBe(seen.length);
    }
  });

  it("leaves out My academy when no house academy exists", () => {
    expect(mainNav({ house: null, academyMode: true, path: p, counts: {} })[0].label).toBe("Overview");
  });
});
