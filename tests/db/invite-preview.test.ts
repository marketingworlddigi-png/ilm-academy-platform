import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 64: the invitation page, the sign-in page and the registration page say which academy and role a link is for. The answer
// is for whoever holds the link, so it is limited to the academy's name, the role and the state of the link.

let db: Db;
let owner: string, academy: string, closedAcademy: string, closedOwner: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const invite = async (user: string, acad: string, email: string, role = "instructor", scopes: string[] | null = null, title: string | null = null) =>
  (await q(user, `select invite_to_academy($1,$2,$3::membership_role,$4::text[],$5) r`, [acad, email, role, scopes, title]))[0].r as string;
const preview = async (user: string | null, token: string | null) =>
  (await q(user, `select invite_preview($1) r`, [token]))[0].r as Record<string, unknown>;

beforeAll(async () => {
  db = await createDb();
  owner = await newUser(db, "owner");
  closedOwner = await newUser(db, "closedOwner");
  academy = (await q(owner, `select register_academy('Preview Academy','preview-academy') r`))[0].r;
  closedAcademy = (await q(closedOwner, `select register_academy('Waiting Academy','waiting-academy') r`))[0].r;
  await db.query(`update academies set status='active' where id = $1`, [academy]);
  await db.query(`update academy_plans set max_teachers = 50 where code = 'starter'`);
});

describe("invite_preview", () => {
  it("names the academy and the role for a good link, to someone who is not signed in", async () => {
    const token = await invite(owner, academy, "aisha@example.com");
    expect(await preview(null, token)).toEqual({ state: "ok", academy: "Preview Academy", role: "instructor", scoped: false, title: null });
  });

  it("marks a limited helper as scoped and carries the job title", async () => {
    const token = await invite(owner, academy, "helper@example.com", "academy_admin", ["fees"], "Accountant");
    expect(await preview(null, token)).toEqual({ state: "ok", academy: "Preview Academy", role: "academy_admin", scoped: true, title: "Accountant" });
  });

  it("marks a full administrator as not scoped", async () => {
    const token = await invite(owner, academy, "boss@example.com", "academy_admin");
    expect(await preview(null, token)).toMatchObject({ state: "ok", role: "academy_admin", scoped: false });
  });

  it("works for a signed-in person as well", async () => {
    const other = await newUser(db, "visitor");
    const token = await invite(owner, academy, "visitor@example.com");
    expect(await preview(other, token)).toMatchObject({ state: "ok", academy: "Preview Academy" });
  });

  it("never returns the email address, the token or who sent it", async () => {
    const token = await invite(owner, academy, "private@example.com");
    const json = JSON.stringify(await preview(null, token));
    expect(json).not.toContain("private@example.com");
    expect(json).not.toContain(token);
    expect(json).not.toContain(owner);
    expect(Object.keys(JSON.parse(json)).sort()).toEqual(["academy", "role", "scoped", "state", "title"]);
  });

  it("says 'used' once the link has been accepted", async () => {
    const joiner = await newUser(db, "joiner");
    const token = await invite(owner, academy, "joiner@example.com");
    await q(joiner, `select accept_invite($1)`, [token]);
    expect(await preview(null, token)).toMatchObject({ state: "used", academy: "Preview Academy" });
  });

  it("says 'revoked' after the academy withdraws it", async () => {
    const token = await invite(owner, academy, "withdrawn@example.com");
    const id = (await su(`select id from academy_invites where email = 'withdrawn@example.com'`))[0].id;
    await q(owner, `select revoke_invite($1)`, [id]);
    expect(await preview(null, token)).toMatchObject({ state: "revoked" });
  });

  it("says 'expired' after fourteen days", async () => {
    const token = await invite(owner, academy, "late@example.com");
    await db.query(`update academy_invites set expires_at = now() - interval '1 minute' where email = 'late@example.com'`);
    expect(await preview(null, token)).toMatchObject({ state: "expired" });
  });

  it("says 'closed' while the academy is not open yet", async () => {
    const token = await invite(closedOwner, closedAcademy, "early@example.com");
    expect(await preview(null, token)).toMatchObject({ state: "closed", academy: "Waiting Academy" });
  });

  it("answers 'unknown' for a made-up, malformed, empty or missing token, and says nothing else", async () => {
    for (const t of ["f".repeat(64), "not-a-token", "", "A".repeat(64), null]) {
      expect(await preview(null, t)).toEqual({ state: "unknown" });
    }
  });

  it("answers 'unknown' once the academy has been deleted", async () => {
    const gone = await newUser(db, "goneOwner");
    const a = (await q(gone, `select register_academy('Gone Academy','gone-academy') r`))[0].r;
    await db.query(`update academies set status='active' where id = $1`, [a]);
    const token = await invite(gone, a, "x@example.com");
    await db.query(`update academies set deleted_at = now() where id = $1`, [a]);
    expect(await preview(null, token)).toEqual({ state: "unknown" });
  });

  it("does not open the invitation table to anyone else", async () => {
    await expect(q(null, `select * from academy_invites`)).rejects.toThrow(/permission denied/);
  });
});
