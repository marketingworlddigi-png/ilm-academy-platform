import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Where the roll number (migration 71) is shown. These read the source, because the pages need a signed-in session to render.
const src = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");

describe("roll numbers on screen", () => {
  it("the roster and the attendance sheet carry each student's roll number, and stay usable before the migration", () => {
    const s = src("src/modules/academy-platform/classroom.ts");
    expect(s).toContain(`"batch_roll_codes"`);
    expect(s).toMatch(/roll_code\?: string \| null/);
    // Before the migration the lookup fails, and the map is simply empty: the roster itself still loads.
    expect(s).toMatch(/for \(const r of rows \?\? \[\]\) if \(r\.roll_code\) out\.set/);
    expect(s).toMatch(/getSheet = cache\(async \(sessionId: string, batchId\?: string\)/);
  });

  it("the teacher's class card and attendance sheet and the admin roster, report and sheet show it", () => {
    for (const f of [
      "src/app/[locale]/my-classes/page.tsx",
      "src/app/[locale]/my-classes/[batch]/attendance/[session]/page.tsx",
      "src/app/[locale]/academy/[slug]/classes/[batch]/attendance/[session]/page.tsx",
    ]) expect(src(f), f).toContain("r.roll_code");
    const batch = src("src/app/[locale]/academy/[slug]/classes/[batch]/page.tsx");
    expect(batch).toContain("rollById");
    expect(batch).toContain("r.roll_code");
  });

  it("both attendance pages pass the batch so the numbers can be looked up", () => {
    expect(src("src/app/[locale]/my-classes/[batch]/attendance/[session]/page.tsx")).toContain("getSheet(session.id, mine.batch.id)");
    expect(src("src/app/[locale]/academy/[slug]/classes/[batch]/attendance/[session]/page.tsx")).toContain("getSheet(session.id, batch.id)");
  });

  it("the Students list searches by it, shows it, and the CSV download starts with it", () => {
    const list = src("src/app/[locale]/academy/[slug]/students/page.tsx");
    expect(list).toContain("s.roll_code");
    expect(list).toContain("Name, roll no., email or phone");
    const csv = src("src/app/[locale]/academy/[slug]/students/export/route.ts");
    expect(csv).toContain(`"Roll number"`);
    expect(csv).toContain("s.roll_code");
  });

  it("the edit-student page and the student's own menu show it", () => {
    expect(src("src/app/[locale]/academy/[slug]/students/[student]/edit/page.tsx")).toContain("Roll no. {s.roll_code}");
    const layout = src("src/app/[locale]/learn/layout.tsx");
    expect(layout).toContain("getMyRollCodes");
    expect(layout).toContain(`t("Roll no.")`);
    // Own record only, and nothing breaks before the migration: an error gives an empty map.
    expect(src("src/modules/academy-platform/student.ts")).toMatch(/if \(error\) return out;/);
  });
});
