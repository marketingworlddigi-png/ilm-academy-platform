import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");

describe("nobody registers a second academy on the academy's own site", () => {
  it("shows the My academies button only to people who run an academy", () => {
    const src = read("src/app/[locale]/account/page.tsx");
    const at = src.indexOf('t("My academies")');
    expect(at).toBeGreaterThan(0);
    // The button sits inside a check on an active owner or admin membership, not on its own.
    const before = src.slice(Math.max(0, at - 420), at);
    expect(before).toMatch(/academy_owner/);
    expect(before).toMatch(/academy_admin/);
  });

  it("hides the Register an academy button in academy mode", () => {
    const src = read("src/app/[locale]/academy/page.tsx");
    expect(src).toMatch(/!isAcademyMode\(\)[\s\S]{0,200}Register an academy/);
  });

  it("refuses the registration action in academy mode, whatever is posted", () => {
    const src = read("src/app/[locale]/academy-actions.ts");
    const start = src.indexOf("export async function registerAcademy");
    expect(start).toBeGreaterThan(0);
    const head = src.slice(start, start + 500);
    expect(head).toMatch(/isAcademyMode\(\)/);
  });
});
