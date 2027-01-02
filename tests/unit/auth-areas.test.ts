import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Some site constants are fixed when a module loads, so the mode is set before any import runs.
vi.hoisted(() => { process.env.NEXT_PUBLIC_SITE_MODE = "academy"; });
import type { SupabaseClient } from "@supabase/supabase-js";
import { areasFor, barAreasFor, elsewhereFor, landingFor, loadRoles, NO_ROLES, staffLandingFor, type Roles } from "@/lib/auth/areas";
import { homeAfterSignIn, staffHome } from "@/modules/academy-platform/landing";

/**
 * Which front door belongs to whom. A student must never be offered the teacher or admin area, a teacher must never be offered the
 * student area unless they also learn, and a failed lookup must never guess at more access (nor redirect anyone).
 */
beforeEach(() => vi.stubEnv("NEXT_PUBLIC_SITE_MODE", "academy"));
afterEach(() => vi.unstubAllEnvs());

const roles = (r: Partial<Roles>): Roles => ({ known: true, platformOwner: false, runs: [], teaches: false, learns: false, ...r });
const keys = (r: Roles) => areasFor(r).map((a) => a.key);

describe("barAreasFor (the thin bar at the top of every page)", () => {
  const bar = (r: Roles) => barAreasFor(r).map((a) => a.key);
  const academy = [{ slug: "al-hikma", name: "Al Hikma" }];

  it("leaves the Student area off the bar for the owner of the platform, even when the owner also studies", () => {
    expect(bar(roles({ platformOwner: true }))).toEqual(["admin"]);
    expect(bar(roles({ platformOwner: true, learns: true }))).toEqual(["admin"]);
    expect(bar(roles({ platformOwner: true, runs: academy, learns: true }))).toEqual(["admin", "dashboard"]);
  });

  it("leaves the Student area off the bar for someone who runs an academy", () => {
    expect(bar(roles({ runs: academy }))).toEqual(["dashboard"]);
    expect(bar(roles({ runs: academy, learns: true }))).toEqual(["dashboard"]);
    expect(bar(roles({ runs: academy, teaches: true, learns: true }))).toEqual(["dashboard", "teacher"]);
  });

  it("still lists My learning in the account menu for staff who also study, so they are never locked out", () => {
    expect(keys(roles({ platformOwner: true, learns: true }))).toEqual(["admin", "student"]);
    expect(keys(roles({ runs: academy, learns: true }))).toEqual(["dashboard", "student"]);
  });

  it("changes nothing for a student, a teacher, a teacher who also learns, or a failed lookup", () => {
    for (const r of [roles({ learns: true }), roles({}), roles({ teaches: true }), roles({ teaches: true, learns: true }), NO_ROLES]) {
      expect(barAreasFor(r)).toEqual(areasFor(r));
    }
    expect(bar(roles({ teaches: true, learns: true }))).toEqual(["teacher", "student"]);
  });

  it("is never empty", () => {
    for (const r of [roles({ platformOwner: true }), roles({ runs: academy }), roles({}), NO_ROLES]) expect(barAreasFor(r).length).toBeGreaterThan(0);
  });
});

describe("areasFor", () => {
  it("gives a student only the Student area", () => {
    expect(areasFor(roles({ learns: true }))).toEqual([{ key: "student", label: "Student area", menu: "My learning", href: "/learn" }]);
  });

  it("gives a brand-new account (no membership, no course yet) the Student area, never an empty list", () => {
    expect(keys(roles({}))).toEqual(["student"]);
  });

  it("gives a teacher only the Teacher area", () => {
    expect(areasFor(roles({ teaches: true }))).toEqual([{ key: "teacher", label: "Teacher area", menu: "My classes", href: "/my-classes" }]);
  });

  it("gives the person who runs one academy that academy's dashboard, and the list when they run several", () => {
    expect(areasFor(roles({ runs: [{ slug: "al-hikma", name: "Al Hikma" }] }))[0]).toMatchObject({ key: "dashboard", href: "/academy/al-hikma" });
    expect(areasFor(roles({ runs: [{ slug: "a", name: "A" }, { slug: "b", name: "B" }] }))[0]).toMatchObject({ key: "dashboard", href: "/academy" });
  });

  it("gives the platform owner the admin console, and adds the other doors only when they hold those roles too", () => {
    expect(keys(roles({ platformOwner: true }))).toEqual(["admin"]);
    expect(keys(roles({ platformOwner: true, teaches: true }))).toEqual(["admin", "teacher"]);
    expect(keys(roles({ platformOwner: true, runs: [{ slug: "x", name: "X" }], teaches: true, learns: true }))).toEqual(["admin", "dashboard", "teacher", "student"]);
  });

  it("never shows a student the teacher, dashboard or admin doors", () => {
    const k = keys(roles({ learns: true }));
    expect(k).not.toContain("teacher");
    expect(k).not.toContain("dashboard");
    expect(k).not.toContain("admin");
  });

  it("shows a teacher who also studies both doors", () => {
    expect(keys(roles({ teaches: true, learns: true }))).toEqual(["teacher", "student"]);
  });

  it("offers one neutral door to the sign-in page when the lookup failed, and never any real area", () => {
    expect(areasFor(NO_ROLES)).toEqual([{ key: "any", label: "My area", menu: "My area", href: "/login" }]);
  });
});

describe("where a person lands", () => {
  it("sends each kind of person to their own place after signing in", () => {
    expect(landingFor(roles({ learns: true }))).toBe("/learn");
    expect(landingFor(roles({}))).toBe("/learn");
    expect(landingFor(roles({ teaches: true }))).toBe("/my-classes");
    expect(landingFor(roles({ teaches: true, learns: true }))).toBe("/my-classes");
    expect(landingFor(roles({ runs: [{ slug: "al-hikma", name: "Al Hikma" }] }))).toBe("/academy/al-hikma");
    expect(landingFor(roles({ platformOwner: true }))).toBe("/admin");
  });

  it("falls back to the students' page when the lookup failed", () => {
    expect(landingFor(NO_ROLES)).toBe("/learn");
  });

  it("keeps the platform's own account page as the students' home in platform mode", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_MODE", "platform");
    expect(landingFor(roles({ learns: true }), "en-pk")).toMatch(/\/account$/);
  });

  it("treats only the owner and academy runners as staff", () => {
    expect(staffLandingFor(roles({ platformOwner: true }))).toBe("/admin");
    expect(staffLandingFor(roles({ runs: [{ slug: "al-hikma", name: "Al Hikma" }] }))).toBe("/academy/al-hikma");
    expect(staffLandingFor(roles({ teaches: true }))).toBeNull();
    expect(staffLandingFor(roles({ learns: true }))).toBeNull();
    expect(staffLandingFor(roles({}))).toBeNull();
    expect(staffLandingFor(NO_ROLES)).toBeNull();
  });
});

describe("elsewhereFor (the students' page opened by someone it is not for)", () => {
  it("moves a teacher with no studies on to their own page", () => {
    expect(elsewhereFor(roles({ teaches: true }))).toBe("/my-classes");
  });

  it("moves the owner and academy runners on to their own pages", () => {
    expect(elsewhereFor(roles({ platformOwner: true }))).toBe("/admin");
    expect(elsewhereFor(roles({ runs: [{ slug: "al-hikma", name: "Al Hikma" }] }))).toBe("/academy/al-hikma");
  });

  it("keeps a student, a brand-new account and a teacher who also studies on the students' page", () => {
    expect(elsewhereFor(roles({ learns: true }))).toBeNull();
    expect(elsewhereFor(roles({}))).toBeNull();
    expect(elsewhereFor(roles({ teaches: true, learns: true }))).toBeNull();
    expect(elsewhereFor(roles({ platformOwner: true, learns: true }))).toBeNull();
  });

  it("never redirects when the lookup failed", () => {
    expect(elsewhereFor(NO_ROLES)).toBeNull();
  });
});

/** A stand-in for the database client that answers the three reads loadRoles makes. */
function fakeClient(answers: {
  owner?: { data: unknown; error: unknown };
  members?: { data: unknown; error: unknown };
  enrolled?: { count: number | null; error?: unknown };
  throws?: boolean;
}): SupabaseClient {
  const owner = answers.owner ?? { data: false, error: null };
  const members = answers.members ?? { data: [], error: null };
  const enrolled = answers.enrolled ?? { count: 0, error: null };
  const chain = (result: unknown) => {
    const c: Record<string, unknown> = {};
    c.select = () => c;
    c.eq = () => c;
    c.then = (resolve: (v: unknown) => unknown) => resolve(result);
    return c;
  };
  return {
    rpc: () => {
      if (answers.throws) throw new Error("network down");
      return Promise.resolve(owner);
    },
    from: (table: string) => chain(table === "memberships" ? members : enrolled),
  } as unknown as SupabaseClient;
}

const academy = (slug: string, name: string, deleted_at: string | null = null) => ({ slug, name, deleted_at });

describe("loadRoles", () => {
  it("reads a student from an enrolment alone", async () => {
    const r = await loadRoles(fakeClient({ enrolled: { count: 2 } }), "u1");
    expect(r).toEqual({ known: true, platformOwner: false, runs: [], teaches: false, learns: true });
  });

  it("reads a student, a teacher and an academy runner from memberships, ignoring deleted academies and repeats, sorted by name", async () => {
    const members = {
      error: null,
      data: [
        { role: "student", academies: academy("s", "S") },
        { role: "instructor", academies: academy("t", "T") },
        { role: "academy_owner", academies: academy("zed", "Zed") },
        { role: "academy_admin", academies: academy("alpha", "Alpha") },
        { role: "academy_admin", academies: academy("alpha", "Alpha") },
        { role: "academy_owner", academies: academy("gone", "Gone", "2026-01-01") },
      ],
    };
    const r = await loadRoles(fakeClient({ members }), "u1");
    expect(r.known).toBe(true);
    expect(r.learns).toBe(true);
    expect(r.teaches).toBe(true);
    expect(r.runs).toEqual([{ slug: "alpha", name: "Alpha" }, { slug: "zed", name: "Zed" }]);
  });

  it("does not count a teacher or student place in an academy that has been deleted", async () => {
    const members = {
      error: null,
      data: [
        { role: "instructor", academies: academy("gone", "Gone", "2026-01-01") },
        { role: "student", academies: academy("gone", "Gone", "2026-01-01") },
      ],
    };
    const r = await loadRoles(fakeClient({ members }), "u1");
    expect(r).toEqual({ known: true, platformOwner: false, runs: [], teaches: false, learns: false });
    // A place whose academy the database did not send back (hidden by the access rules) still counts: only an explicit deletion removes it.
    const hidden = { error: null, data: [{ role: "instructor", academies: null }, { role: "student", academies: null }] };
    const h = await loadRoles(fakeClient({ members: hidden }), "u1");
    expect(h.teaches).toBe(true);
    expect(h.learns).toBe(true);
  });

  it("reads the platform owner from the database check, and only a true answer counts", async () => {
    expect((await loadRoles(fakeClient({ owner: { data: true, error: null } }), "u1")).platformOwner).toBe(true);
    expect((await loadRoles(fakeClient({ owner: { data: "yes", error: null } }), "u1")).platformOwner).toBe(false);
    expect((await loadRoles(fakeClient({ owner: { data: null, error: null } }), "u1")).platformOwner).toBe(false);
  });

  it("answers 'unknown' (never more access) when a read fails or throws", async () => {
    expect(await loadRoles(fakeClient({ members: { data: null, error: { message: "boom" } } }), "u1")).toEqual(NO_ROLES);
    expect(await loadRoles(fakeClient({ owner: { data: null, error: { message: "boom" } } }), "u1")).toEqual(NO_ROLES);
    expect(await loadRoles(fakeClient({ throws: true }), "u1")).toEqual(NO_ROLES);
  });
});

describe("sign-in landing, end to end with the lookup", () => {
  it("sends a teacher to My classes, a student to My learning, the owner to the console, and keeps teachers out of the staff home", async () => {
    const teacher = fakeClient({ members: { error: null, data: [{ role: "instructor", academies: academy("a", "A") }] } });
    const student = fakeClient({ members: { error: null, data: [{ role: "student", academies: academy("a", "A") }] } });
    const owner = fakeClient({ owner: { data: true, error: null } });
    expect(await homeAfterSignIn(teacher, "u", "en-pk")).toBe("/my-classes");
    expect(await homeAfterSignIn(student, "u", "en-pk")).toBe("/learn");
    expect(await homeAfterSignIn(owner, "u", "en-pk")).toBe("/admin");
    expect(await staffHome(teacher, "u", "en-pk")).toBeNull();
    expect(await staffHome(student, "u", "en-pk")).toBeNull();
    expect(await staffHome(owner, "u", "en-pk")).toBe("/admin");
  });

  it("never breaks sign-in when the lookup fails", async () => {
    expect(await homeAfterSignIn(fakeClient({ throws: true }), "u", "en-pk")).toBe("/learn");
    expect(await staffHome(fakeClient({ throws: true }), "u", "en-pk")).toBeNull();
  });
});
