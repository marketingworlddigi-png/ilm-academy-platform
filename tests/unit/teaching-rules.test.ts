import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  ATTENDANCE_LOOKBACK_MS, ATTENDANCE_OPENS_BEFORE_MS, attendanceOpen, attendanceOpensAt, sessionsToMark, upcomingSessions, type TeacherSession,
} from "@/modules/academy-platform/teaching-rules";

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const NOW = Date.parse("2026-12-29T12:00:00Z");
const at = (offsetMs: number) => new Date(NOW + offsetMs).toISOString();
const session = (id: string, startOffset: number, status: TeacherSession["status"] = "scheduled", lengthMs = 30 * 60_000): TeacherSession =>
  ({ id, status, starts_at: at(startOffset), ends_at: at(startOffset + lengthMs) });

describe("when a teacher can take attendance", () => {
  it("opens one hour before the class, the same hour the database allows", () => {
    expect(ATTENDANCE_OPENS_BEFORE_MS).toBe(HOUR);
    expect(attendanceOpensAt(at(2 * HOUR)).toISOString()).toBe(at(HOUR));
    expect(attendanceOpen(session("a", HOUR + 60_000), NOW)).toBe(false);
    expect(attendanceOpen(session("b", HOUR), NOW)).toBe(true);
    expect(attendanceOpen(session("c", 10 * 60_000), NOW)).toBe(true);
  });

  it("stays open for a class that has started or finished", () => {
    expect(attendanceOpen(session("a", -5 * 60_000), NOW)).toBe(true);
    expect(attendanceOpen(session("b", -3 * DAY), NOW)).toBe(true);
  });

  it("is never open for a cancelled class or a broken date", () => {
    expect(attendanceOpen(session("a", -HOUR, "cancelled"), NOW)).toBe(false);
    expect(attendanceOpen({ starts_at: "not a date", status: "scheduled" }, NOW)).toBe(false);
  });
});

describe("the list of classes waiting for attendance", () => {
  const all = [
    session("future", 3 * HOUR),
    session("soon", 30 * 60_000),
    session("today", -2 * HOUR),
    session("yesterday", -DAY),
    session("held", -2 * DAY, "held"),
    session("cancelled", -3 * DAY, "cancelled"),
    session("old", -(ATTENDANCE_LOOKBACK_MS + DAY)),
  ];

  it("lists only scheduled classes that are open, not older than two weeks, newest first", () => {
    expect(sessionsToMark(all, NOW).map((s) => s.id)).toEqual(["soon", "today", "yesterday"]);
  });

  it("is empty when nothing is waiting", () => {
    expect(sessionsToMark([], NOW)).toEqual([]);
    expect(sessionsToMark([session("far", 5 * DAY)], NOW)).toEqual([]);
  });

  it("does not change the list it is given", () => {
    const copy = all.map((s) => s.id);
    sessionsToMark(all, NOW);
    expect(all.map((s) => s.id)).toEqual(copy);
  });
});

describe("the classes still to come", () => {
  it("lists scheduled classes that have not finished, soonest first, and drops held, cancelled and finished ones", () => {
    const rows = [
      session("later", 2 * DAY),
      session("now", -10 * 60_000),
      session("over", -2 * HOUR),
      session("tomorrow", DAY),
      session("held", HOUR, "held"),
      session("cancelled", 2 * HOUR, "cancelled"),
    ];
    expect(upcomingSessions(rows, NOW).map((s) => s.id)).toEqual(["now", "tomorrow", "later"]);
  });
});

// Teachers have a front door and a place to land. These read the source, because the pages need a signed-in teacher to open.
describe("the teacher sign-in wiring", () => {
  const read = (p: string) => readFileSync(p, "utf8");

  it("has a Teacher login link in the footer that opens the team sign-in", () => {
    const footer = read("src/components/academy-site/footer.tsx");
    expect(footer).toContain('href="/login?for=team"');
    expect(footer).not.toContain("next=%2Fmy-classes");
    expect(footer).toContain("Teacher login");
  });

  it("puts both logins at the very bottom of the footer, as buttons, not as two plain list links", () => {
    const footer = read("src/components/academy-site/footer.tsx");
    expect(footer).toContain("Student login");
    expect(footer).toContain('href="/login"');
    // Each appears once, after the link columns, in the last bar beside the copyright line.
    expect(footer.split("Student login").length - 1).toBe(1);
    expect(footer.split("Teacher login").length - 1).toBe(1);
    expect(footer.indexOf("Student login")).toBeGreaterThan(footer.indexOf('aria-label="The academy"'));
    expect(footer.indexOf("Student login")).toBeGreaterThan(footer.indexOf("All rights reserved."));
    // Small pills like the ones in the top bar, so they sit level with the copyright text rather than towering over it.
    expect(footer).toMatch(/min-h-8[^"]*rounded-full[^"]*bg-gold[^"]*">\s*<LoginIcon kind="student"/);
    expect(footer).not.toMatch(/min-h-11[^"]*">\s*<LoginIcon/);
    // The old banner above the link columns is gone.
    expect(footer).not.toContain("Already learning or teaching with us?");
  });

  it("shows the contact email in the bar above the header, only when an email is set", () => {
    const header = read("src/components/academy-site/header.tsx");
    const strip = read("src/components/academy-site/login-strip.tsx");
    expect(header).toContain("email={contact().email}");
    expect(strip).toContain("email?: string | null");
    expect(strip).toContain("{email && (");
    // The bar carries the email and the two login pills only: no sentence about going to your classes.
    expect(strip).not.toContain("Already learning or teaching with us?");
    expect(strip).toContain("href={`mailto:${email}`}");
  });

  it("puts Student login and Teacher login in a bar above the header, and Teacher login in the phone menu", () => {
    const strip = read("src/components/academy-site/login-strip.tsx");
    expect(strip).toContain("Student login");
    expect(strip).toContain("Teacher login");
    // A signed-in person sees only the doors that are theirs, decided by lib/auth/areas.ts (see auth-areas.test.ts).
    expect(strip).toContain("barAreasFor(roles ?? NO_ROLES)");
    expect(strip).toContain("useRoles()");
    expect(read("src/lib/auth/areas.ts")).toContain('label: "Student area"');
    expect(read("src/lib/auth/areas.ts")).toContain('label: "Teacher area"');

    const header = read("src/components/academy-site/header.tsx");
    expect(header).toContain('TEACHER_LOGIN_HREF = "/login?for=team"');
    expect(header).toContain("<LoginStrip");
    // The bar comes before the sticky header, so the header still sticks while the bar scrolls away.
    expect(header.indexOf("<LoginStrip")).toBeLessThan(header.indexOf('<header className="sticky'));

    const nav = read("src/components/academy-site/nav.tsx");
    expect(nav).toContain("data.teacherLoginHref");
    expect(nav).toContain("Teacher login");
  });

  it("sends a teacher to My classes after sign-in, and keeps teachers out of the staff home", () => {
    const landing = read("src/modules/academy-platform/landing.ts");
    expect(landing).toContain("landingFor(await loadRoles(supabase, userId), locale)");
    expect(landing).toContain("staffLandingFor(await loadRoles(supabase, userId), locale)");
    const areas = read("src/lib/auth/areas.ts");
    expect(areas).toContain('role === "instructor"');
    expect(areas).toContain('href(locale, "/my-classes")');
    // Only the admin console and an academy dashboard count as the staff home, so a teacher or a student is never sent there.
    expect(areas).toContain('a.key === "admin" || a.key === "dashboard"');
  });

  it("gives teachers the team's sign-in, with a way to create an account, whether they come from the button or from My classes", () => {
    const login = read("src/app/[locale]/login/page.tsx");
    // The button's address and the address My classes sends a signed-out visitor to show the same page.
    expect(login).toContain('next.startsWith("/my-classes")');
    expect(login).toContain("if (!inviteToken && (isTeamEntry(sp.for) || teacher)) {");
    expect(login).toContain('eyebrow="Teacher and team sign-in"');
    expect(login).toContain("Create your team account");
    // The return address from My classes survives the sign-in, and a wrong password comes back to the same door.
    expect(login).toContain('{next && <input type="hidden" name="next" value={next} />}');
    expect(login).toContain('<input type="hidden" name="for" value="team" />');
    // No second, teacher-only page without a way to register is left behind, and a student's page never offers student registration to a teacher.
    expect(login).not.toContain('"Teacher login"');
    expect(login).not.toContain("Not a teacher?");
    expect(login).not.toMatch(/teacher[^\n]*Register as a student/i);
  });

  it("checks in the action that the batch is the teacher's own before saving attendance", () => {
    const action = read("src/app/[locale]/my-classes-actions.ts");
    expect(action).toContain("getMyBatch(user.id, batchId.data)");
    expect(action).toContain("attendanceOpen(session");
    expect(action).toContain("inBatch.has(id)");
    // A teacher is never redirected to a staff address they cannot open.
    expect(action).not.toContain("/academy/");
  });
});
