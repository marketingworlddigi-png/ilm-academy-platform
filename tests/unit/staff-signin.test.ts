import { describe, expect, it } from "vitest";
import { cleanCode, isStaffPath, needsCode, staffLoginFor, staffNext, STAFF_ERRORS } from "@/lib/auth/staff";

describe("which addresses belong to the staff areas", () => {
  it("counts the owner's pages and every academy dashboard page", () => {
    for (const p of ["/admin", "/admin/", "/admin/overview", "/admin/fees", "/admin/security", "/academy", "/academy/al-hikma", "/academy/al-hikma/students", "/academy/al-hikma/fees/online"]) {
      expect(isStaffPath(p), p).toBe(true);
    }
  });
  it("leaves out the staff sign-in itself, so a signed-out visitor can reach it", () => {
    expect(isStaffPath("/admin/login")).toBe(false);
    expect(isStaffPath("/admin/login?next=%2Fadmin")).toBe(false);
  });
  it("leaves out public and student pages", () => {
    for (const p of ["/", "/login", "/signup", "/courses", "/account", "/free-trial", "/learn/x", "/administrator", "/academies"]) {
      expect(isStaffPath(p), p).toBe(false);
    }
  });
  it("leaves out the academy registration page but counts the lesson editors as staff pages", () => {
    expect(isStaffPath("/academy/register")).toBe(false);
    expect(isStaffPath("/academy/al-hikma/courses/c1/lessons/l1/quiz")).toBe(true);
    expect(isStaffPath("/academy/al-hikma/courses/c1")).toBe(true);
  });
  it("ignores a language prefix and a query", () => {
    expect(isStaffPath("/en-pk/admin/overview")).toBe(true);
    expect(isStaffPath("/en-pk/admin/login")).toBe(false);
    expect(isStaffPath("/admin?x=1")).toBe(true);
  });
});

describe("where a signed-out visitor is sent", () => {
  it("keeps the page and its query for the way back", () => {
    const to = staffLoginFor(new URL("https://example.com/academy/al-hikma/fees?month=2026-12"));
    expect(to).toBe("/admin/login?next=" + encodeURIComponent("/academy/al-hikma/fees?month=2026-12"));
  });
  it("drops the background-request marker Next.js adds", () => {
    expect(staffLoginFor(new URL("https://example.com/admin/overview?_rsc=abc12"))).toBe("/admin/login?next=" + encodeURIComponent("/admin/overview"));
    expect(staffLoginFor(new URL("https://example.com/admin?a=1&_rsc=zz"))).toBe("/admin/login?next=" + encodeURIComponent("/admin?a=1"));
  });
  it("sends the plain dashboard address when there is no query", () => {
    expect(staffLoginFor(new URL("https://example.com/admin"))).toBe("/admin/login?next=%2Fadmin");
  });
});

describe("the page to return to after signing in", () => {
  it("accepts a path inside a staff area", () => {
    expect(staffNext("/admin/fees")).toBe("/admin/fees");
    expect(staffNext("/academy/al-hikma/students?x=1")).toBe("/academy/al-hikma/students?x=1");
  });
  it("refuses everything else, so the way back can never be turned into a redirect to another site", () => {
    for (const bad of ["https://evil.example/admin", "//evil.example", "/\\evil.example", "/admin/../login", "/admin/./x", "/login", "/account", "/", "", null, undefined, 5, "admin"]) {
      expect(staffNext(bad), String(bad)).toBeNull();
    }
  });
  it("refuses the staff sign-in itself, which would loop", () => {
    expect(staffNext("/admin/login")).toBeNull();
  });
});

describe("the code step", () => {
  it("is needed only when the account has two-step sign-in on and the code has not been given", () => {
    expect(needsCode({ currentLevel: "aal1", nextLevel: "aal2" })).toBe(true);
    expect(needsCode({ currentLevel: "aal2", nextLevel: "aal2" })).toBe(false);
    expect(needsCode({ currentLevel: "aal1", nextLevel: "aal1" })).toBe(false);
    expect(needsCode(null)).toBe(false);
    expect(needsCode(undefined)).toBe(false);
  });
  it("reads six digits however they were typed", () => {
    expect(cleanCode("123456")).toBe("123456");
    expect(cleanCode(" 123 456 ")).toBe("123456");
    expect(cleanCode("123-456")).toBe("123456");
  });
  it("refuses anything else", () => {
    for (const bad of ["", "12345", "1234567", "12345a", "abcdef", null, undefined]) expect(cleanCode(bad), String(bad)).toBeNull();
  });
});

describe("the messages on the staff sign-in page", () => {
  it("are fixed text keyed by short codes, and none reveals whether an account exists", () => {
    expect(Object.keys(STAFF_ERRORS)).toEqual(expect.arrayContaining(["fields", "creds", "notstaff", "digits", "code", "timeout"]));
    expect(STAFF_ERRORS.creds).toBe("Incorrect email or password.");
    for (const text of Object.values(STAFF_ERRORS)) expect(text).not.toMatch(/no account|not registered|does not exist|wrong password/i);
  });
});
