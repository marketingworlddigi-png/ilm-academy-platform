import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isStaffOnly, NO_ROLES, type Roles } from "@/lib/auth/areas";

const roles = (over: Partial<Roles>): Roles => ({ known: true, platformOwner: false, runs: [], teaches: false, learns: false, ...over });

describe("isStaffOnly: who is not shown the students' account page", () => {
  it("is true for someone who only teaches", () => {
    expect(isStaffOnly(roles({ teaches: true }))).toBe(true);
  });

  it("is true for someone who only runs an academy, or owns the platform", () => {
    expect(isStaffOnly(roles({ runs: [{ slug: "a", name: "A" }] }))).toBe(true);
    expect(isStaffOnly(roles({ platformOwner: true }))).toBe(true);
  });

  it("is false for a teacher or owner who also studies, because the student parts are theirs too", () => {
    expect(isStaffOnly(roles({ teaches: true, learns: true }))).toBe(false);
    expect(isStaffOnly(roles({ platformOwner: true, learns: true }))).toBe(false);
  });

  it("is false for a student and for a new account with no role", () => {
    expect(isStaffOnly(roles({ learns: true }))).toBe(false);
    expect(isStaffOnly(roles({}))).toBe(false);
  });

  it("is false when the lookup failed, so the page stays the safe student one", () => {
    expect(isStaffOnly(NO_ROLES)).toBe(false);
    expect(isStaffOnly({ ...NO_ROLES, teaches: true })).toBe(false);
  });
});

describe("the account page", () => {
  const src = readFileSync("src/app/[locale]/account/page.tsx", "utf8");

  it("only applies the staff version on the academy's own site", () => {
    expect(src).toMatch(/isAcademyMode\(\) && isStaffOnly\(/);
  });

  it("keeps the plan, courses, background form and payments for students only", () => {
    expect(src).toMatch(/\{!staffOnly && \(<>\s*<div className="grid gap-4 sm:grid-cols-3">/);
    expect(src).toContain("{background && !staffOnly && (");
    expect(src).toContain("{!staffOnly && <Button href={href(locale, \"/account/payments\")}");
  });

  it("gives a teacher a way to their classes, and calls the role Teacher", () => {
    expect(src).toContain('href={href(locale, "/my-classes")}>My classes');
    expect(src).toContain('"Teacher"');
  });
});
