import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 65: the Team page remembers that an invitation was emailed, so it can show an "Emailed" tag on the waiting row.

let db: Db;
let owner: string, teacher: string, student: string, outsider: string, otherOwner: string;
let academy: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const invite = async (email: string, acad = academy, by = owner): Promise<string> => {
  await q(by, `select invite_to_academy($1,$2,'instructor'::membership_role) t`, [acad, email]);
  return (await su(`select id from academy_invites where academy_id=$1 and email=$2 order by created_at desc limit 1`, [acad, email]))[0].id;
};
const stamp = (user: string | null, id: string) => q(user, `select mark_invite_emailed($1)`, [id]);
const emailedAt = async (id: string) => (await su(`select emailed_at from academy_invites where id=$1`, [id]))[0].emailed_at;

beforeAll(async () => {
  db = await createDb();
  [owner, teacher, student, outsider, otherOwner] = await Promise.all(["owner", "teacher", "student", "outsider", "otherOwner"].map((n) => newUser(db, n)));
  academy = (await q(owner, `select register_academy('Team Academy','team-academy') r`))[0].r;
  await q(otherOwner, `select register_academy('Other Academy','other-academy') r`);
  await db.exec(`update academies set status='active'`);
  await db.exec(`update academy_plans set max_teachers = 50 where code = 'starter'`);
  await db.query(
    `insert into memberships (academy_id,user_id,role) values ($1,$2,'instructor'), ($1,$3,'student')`,
    [academy, teacher, student],
  );
});

describe("mark_invite_emailed", () => {
  it("leaves emailed_at empty on a new invitation", async () => {
    const id = await invite("aisha@example.com");
    expect(await emailedAt(id)).toBeNull();
  });

  it("lets the owner record that the email was sent", async () => {
    const id = await invite("bilal@example.com");
    await stamp(owner, id);
    expect(await emailedAt(id)).not.toBeNull();
  });

  it("moves the time forward when the email is sent a second time", async () => {
    const id = await invite("hana@example.com");
    await stamp(owner, id);
    await su(`update academy_invites set emailed_at = now() - interval '2 hours' where id=$1`, [id]);
    const before = new Date(await emailedAt(id)).getTime();
    await stamp(owner, id);
    expect(new Date(await emailedAt(id)).getTime()).toBeGreaterThan(before);
  });

  it("refuses a teacher, a student, someone with no role and the owner of another academy", async () => {
    const id = await invite("carim@example.com");
    for (const who of [teacher, student, outsider, otherOwner]) {
      expect(await failure(who, `select mark_invite_emailed($1)`, [id])).toMatch(/Invitation not found/);
    }
    expect(await emailedAt(id)).toBeNull();
  });

  it("refuses someone who is not signed in", async () => {
    const id = await invite("dina@example.com");
    expect(await failure(null, `select mark_invite_emailed($1)`, [id])).not.toBeNull();
    expect(await emailedAt(id)).toBeNull();
  });

  it("says the same thing for an invitation that does not exist", async () => {
    expect(await failure(owner, `select mark_invite_emailed('00000000-0000-0000-0000-000000000000')`)).toMatch(/Invitation not found/);
  });

  it("does not stamp an invitation that was cancelled", async () => {
    const id = await invite("emaan@example.com");
    await q(owner, `select revoke_invite($1)`, [id]);
    await stamp(owner, id);
    expect(await emailedAt(id)).toBeNull();
  });

  it("does not stamp an invitation that was already accepted", async () => {
    const id = await invite("farah@example.com");
    await su(`update academy_invites set status='accepted' where id=$1`, [id]);
    await stamp(owner, id);
    expect(await emailedAt(id)).toBeNull();
  });

  it("is not callable by the public role", async () => {
    const rows = await su(`select has_function_privilege('anon', 'public.mark_invite_emailed(uuid)', 'execute') a, has_function_privilege('authenticated', 'public.mark_invite_emailed(uuid)', 'execute') u`);
    expect(rows[0]).toEqual({ a: false, u: true });
  });
});
