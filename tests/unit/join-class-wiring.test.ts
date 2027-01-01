import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Source checks for the join-class flow: every join button goes through the join page, and nothing in the pages hands out the raw meeting link.

const read = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const JOIN = read("src/app/[locale]/join/[session]/page.tsx");
const LOADER = read("src/modules/academy-platform/class-join.ts");
const ATTEND = read("src/app/[locale]/my-classes/[batch]/attendance/[session]/page.tsx");
const CLASSROOM = read("src/modules/academy-platform/classroom.ts");
const STUDENT_PAGE = read("src/app/[locale]/learn/classes/page.tsx");
const TEACHER_PAGE = read("src/app/[locale]/my-classes/page.tsx");
const ADMIN_BATCH = read("src/app/[locale]/academy/[slug]/classes/[batch]/page.tsx");
const TIMETABLE = read("src/components/class-timetable.tsx");

describe("the join page", () => {
  it("sends a signed-out visitor to sign in and back to the same class afterwards", () => {
    expect(JOIN).toMatch(/if \(!user\) redirect\(loginUrl\(locale, href\(locale, `\/join\/\$\{session\}`\)\)\)/);
  });

  it("only looks a class up for a real id, and only redirects to the meeting when the class is open", () => {
    expect(JOIN).toMatch(/UUID\.test\(session\) \? await joinClass\(session, currentTime\(\)\)/);
    expect(JOIN).toMatch(/r\?\.state === "open" && r\.link\) redirect\(r\.link\)/);
    expect(JOIN.match(/redirect\(r\.link\)/g)).toHaveLength(1);
  });

  it("is never cached and is kept out of search results", () => {
    expect(JOIN).toContain('export const dynamic = "force-dynamic"');
    expect(JOIN).toMatch(/robots: \{ index: false, follow: false \}/);
  });

  it("reads the link through the database function, so the batch's current link is always the one used", () => {
    expect(LOADER).toContain('call<JoinResult>("class_join"');
  });
});

describe("no page hands out the raw meeting link", () => {
  it("the timetable links only to the join page", () => {
    expect(TIMETABLE).toContain("joinHref(joinBase, c.id)");
    expect(TIMETABLE).not.toMatch(/join_url/);
  });

  it("the student and teacher class pages pass only whether a link exists", () => {
    for (const src of [STUDENT_PAGE, TEACHER_PAGE]) {
      expect(src).toContain("has_link");
      expect(src).toContain('joinBase={href(locale, "/join")}');
      expect(src).not.toMatch(/href=\{[^}]*join_url/);
    }
  });
});

describe("attendance and the admin batch page", () => {
  it("shows who clicked Join as a hint, without choosing anyone's attendance", () => {
    expect(CLASSROOM).toContain("export const getJoined");
    expect(ATTEND).toContain("getJoined(session.id)");
    expect(ATTEND).toContain("a hint, not a record of who was there");
  });

  it("warns the admin about upcoming classes with no link, and marks a class that has its own link", () => {
    expect(ADMIN_BATCH).toContain("No link");
    expect(ADMIN_BATCH).toContain("Own link");
    expect(ADMIN_BATCH).toMatch(/hasLink = \(s: SessionRow\) => Boolean\(s\.join_url \?\? batch\.join_url\)/);
  });
});
