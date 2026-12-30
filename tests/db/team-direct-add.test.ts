import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 63: add someone to the team from a form. A confirmed account joins at once; anyone else is held for 30 days and joins the
// first time they sign in with that exact, confirmed address. A held place can never be redeemed through a link.

let db: Db;
let owner: string, fullAdmin: string, limitedAdmin: string, teacher: string, student: string, outsider: string, otherOwner: string;
let academy: string, other: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const userWithEmail = async (email: string, confirmed = true): Promise<string> =>
  (await su(`insert into auth.users (email, raw_user_meta_data, email_confirmed_at) values ($1,'{}'::jsonb,${confirmed ? "now()" : "null"}) returning id`, [email]))[0].id;
const add = (user: string | null, email: string, role = "instructor", scopes: string[] | null = null, title: string | null = null, acad = academy) =>
  q(user, `select add_team_member($1,$2,$3::membership_role,$4::text[],$5) r`, [acad, email, role, scopes, title]);
const membership = async (user: string, role: string, acad = academy) =>
  (await su(`select status, scopes, staff_title from memberships where academy_id=$1 and user_id=$2 and role=$3::membership_role`, [acad, user, role]))[0];
const openRows = async (email: string, acad = academy) =>
  su(`select id, status, direct, role, scopes, staff_title, expires_at from academy_invites where academy_id=$1 and email=$2 order by created_at`, [acad, email]);

beforeAll(async () => {
  db = await createDb();
  [owner, fullAdmin, limitedAdmin, teacher, student, outsider, otherOwner] = await Promise.all(
    ["owner", "fullAdmin", "limitedAdmin", "teacher", "student", "outsider", "otherOwner"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Team Academy','team-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Academy','other-academy') r`))[0].r;
  await db.exec(`update academies set status='active'`);
  await db.exec(`update academy_plans set max_teachers = 50 where code = 'starter'`);   // the limit has its own test below
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes,staff_title) values
       ($1,$2,'academy_admin',null,null), ($1,$3,'academy_admin',array['fees'],'Accountant'),
       ($1,$4,'instructor',null,null), ($1,$5,'student',null,null)`,
    [academy, fullAdmin, limitedAdmin, teacher, student],
  );
});

describe("add_team_member: someone who already has a confirmed account", () => {
  it("puts them on the team at once and reports 'joined'", async () => {
    const id = await userWithEmail("aisha@example.com");
    expect((await add(owner, "aisha@example.com"))[0].r).toBe("joined");
    expect((await membership(id, "instructor")).status).toBe("active");
  });
  it("matches the address without regard to case or spaces", async () => {
    const id = await userWithEmail("bilal@example.com");
    expect((await add(owner, "  Bilal@Example.COM "))[0].r).toBe("joined");
    expect((await membership(id, "instructor")).status).toBe("active");
  });
  it("can make a limited helper with the permissions and title it was given", async () => {
    const id = await userWithEmail("hana@example.com");
    expect((await add(owner, "hana@example.com", "academy_admin", ["students", "classes"], "Front desk"))[0].r).toBe("joined");
    const m = await membership(id, "academy_admin");
    expect(m.scopes).toEqual(["classes", "students"]);
    expect(m.staff_title).toBe("Front desk");
  });
  it("closes an invitation link that was still open for the same address and role", async () => {
    const id = await userWithEmail("idris@example.com");
    await q(owner, `select invite_to_academy($1,'idris@example.com','instructor')`, [academy]);
    expect((await add(owner, "idris@example.com"))[0].r).toBe("joined");
    expect((await membership(id, "instructor")).status).toBe("active");
    expect((await openRows("idris@example.com")).every((r) => r.status !== "pending")).toBe(true);
  });
});

describe("add_team_member: someone who has not confirmed an account", () => {
  it("holds a place for an address nobody has used, for 30 days, and reports 'waiting'", async () => {
    expect((await add(owner, "newperson@example.com"))[0].r).toBe("waiting");
    const rows = await openRows("newperson@example.com");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "pending", direct: true, role: "instructor" });
    const days = (new Date(rows[0].expires_at).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29);
    expect(days).toBeLessThan(31);
  });
  it("holds a place when the account exists but its email is not confirmed, and adds no membership yet", async () => {
    const id = await userWithEmail("unconfirmed@example.com", false);
    expect((await add(owner, "unconfirmed@example.com"))[0].r).toBe("waiting");
    expect(await membership(id, "instructor")).toBeUndefined();
  });
  it("replaces the earlier held place when the same address is added again", async () => {
    await add(owner, "twice@example.com", "academy_admin", ["students"], "Front desk");
    await add(owner, "twice@example.com", "academy_admin", ["fees"], "Accounts");
    const rows = await openRows("twice@example.com");
    expect(rows).toHaveLength(2);
    expect(rows.filter((r) => r.status === "pending")).toHaveLength(1);
    expect(rows.find((r) => r.status === "pending")).toMatchObject({ role: "academy_admin", staff_title: "Accounts", scopes: ["fees"] });
  });
});

describe("claim_team_invites: the first sign-in", () => {
  it("applies a held place for the matching confirmed account, once", async () => {
    await add(owner, "late@example.com", "academy_admin", ["announcements"], "Notices");
    const id = await userWithEmail("late@example.com");
    expect((await q(id, `select claim_team_invites() n`))[0].n).toBe(1);
    const m = await membership(id, "academy_admin");
    expect(m).toMatchObject({ status: "active", scopes: ["announcements"], staff_title: "Notices" });
    expect((await q(id, `select claim_team_invites() n`))[0].n).toBe(0);
    expect((await openRows("late@example.com"))[0].status).toBe("accepted");
  });
  it("does nothing for a different person, and nothing until the email is confirmed", async () => {
    await add(owner, "careful@example.com");
    const stranger = await userWithEmail("stranger@example.com");
    expect((await q(stranger, `select claim_team_invites() n`))[0].n).toBe(0);
    expect(await membership(stranger, "instructor")).toBeUndefined();

    const id = await userWithEmail("careful@example.com", false);
    expect((await q(id, `select claim_team_invites() n`))[0].n).toBe(0);
    expect(await membership(id, "instructor")).toBeUndefined();
    await su(`update auth.users set email_confirmed_at = now() where id = $1`, [id]);
    expect((await q(id, `select claim_team_invites() n`))[0].n).toBe(1);
    expect((await membership(id, "instructor")).status).toBe("active");
  });
  it("ignores a held place that has expired", async () => {
    await add(owner, "expired@example.com");
    await su(`update academy_invites set expires_at = now() - interval '1 day' where email = 'expired@example.com'`);
    const id = await userWithEmail("expired@example.com");
    expect((await q(id, `select claim_team_invites() n`))[0].n).toBe(0);
    expect(await membership(id, "instructor")).toBeUndefined();
  });
  it("ignores a held place the academy cancelled, using the same Cancel button as an invitation", async () => {
    await add(owner, "cancelled@example.com");
    const rowId = (await openRows("cancelled@example.com"))[0].id;
    await q(owner, `select revoke_invite($1)`, [rowId]);
    const id = await userWithEmail("cancelled@example.com");
    expect((await q(id, `select claim_team_invites() n`))[0].n).toBe(0);
    expect(await membership(id, "instructor")).toBeUndefined();
  });
  it("leaves the place waiting while the academy is not open", async () => {
    await add(owner, "closed@example.com");
    await su(`update academies set status = 'suspended' where id = $1`, [academy]);
    const id = await userWithEmail("closed@example.com");
    expect((await q(id, `select claim_team_invites() n`))[0].n).toBe(0);
    await su(`update academies set status = 'active' where id = $1`, [academy]);
    expect((await q(id, `select claim_team_invites() n`))[0].n).toBe(1);
  });
  it("is not available to a visitor who is not signed in", async () => {
    expect(await failure(null, `select claim_team_invites() n`)).toMatch(/permission denied/i);
  });
});

describe("a held place cannot be redeemed through a link", () => {
  it("no token opens it, and the stored hash is not one anybody was given", async () => {
    await add(owner, "nolink@example.com");
    const hash = (await su(`select token_hash h from academy_invites where email = 'nolink@example.com'`))[0].h as string;
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    const id = await userWithEmail("nolink@example.com");
    for (const guess of [hash, "nolink@example.com", "", "0".repeat(64)]) {
      expect(await failure(id, `select accept_invite($1)`, [guess]), guess).toMatch(/not valid any more/);
    }
    expect(await membership(id, "instructor")).toBeUndefined();
  });
});

describe("who may add people", () => {
  it("lets the owner add a full administrator", async () => {
    const id = await userWithEmail("newadmin@example.com");
    expect((await add(owner, "newadmin@example.com", "academy_admin"))[0].r).toBe("joined");
    expect((await membership(id, "academy_admin")).scopes).toBeNull();
  });
  it("lets a full administrator add a teacher or a helper, but not another full administrator", async () => {
    await userWithEmail("t2@example.com");
    expect((await add(fullAdmin, "t2@example.com"))[0].r).toBe("joined");
    expect((await add(fullAdmin, "h2@example.com", "academy_admin", ["fees"]))[0].r).toBe("waiting");
    expect(await failure(fullAdmin, `select add_team_member($1,'x@example.com','academy_admin')`, [academy])).toMatch(/Not allowed/);
  });
  it("refuses a limited helper, a teacher, a student, an outsider, a visitor and another academy's owner", async () => {
    for (const u of [limitedAdmin, teacher, student, outsider, otherOwner]) {
      expect(await failure(u, `select add_team_member($1,'denied@example.com','instructor')`, [academy]), String(u)).toMatch(/Not allowed/);
    }
    expect(await failure(null, `select add_team_member($1,'denied@example.com','instructor')`, [academy])).not.toBeNull();
    expect(await openRows("denied@example.com")).toHaveLength(0);
  });
  it("cannot be used to reach another academy", async () => {
    expect(await failure(owner, `select add_team_member($1,'x@example.com','instructor')`, [other])).toMatch(/Not allowed/);
  });
  it("keeps the helper function out of the app's reach", async () => {
    expect(await failure(owner, `select apply_team_membership($1,$2,'instructor'::membership_role,null,null)`, [academy, owner])).toMatch(/permission denied/i);
  });
});

describe("what is checked before anything is saved", () => {
  it("rejects a student role, an unknown role and a bad address", async () => {
    expect(await failure(owner, `select add_team_member($1,'a@example.com','student')`, [academy])).toMatch(/teacher or an admin/);
    expect(await failure(owner, `select add_team_member($1,'not-an-email','instructor')`, [academy])).toMatch(/valid email/);
    expect(await failure(owner, `select add_team_member($1,'','instructor')`, [academy])).toMatch(/valid email/);
  });
  it("rejects permissions or a title on a teacher, empty or unknown permissions, and a title that is too short", async () => {
    expect(await failure(owner, `select add_team_member($1,'a@example.com','instructor',array['fees'])`, [academy])).toMatch(/does not get helper permissions/);
    expect(await failure(owner, `select add_team_member($1,'a@example.com','instructor',null,'Tutor')`, [academy])).toMatch(/does not get helper permissions/);
    expect(await failure(owner, `select add_team_member($1,'a@example.com','academy_admin',array[]::text[])`, [academy])).toMatch(/what this person may do/);
    expect(await failure(owner, `select add_team_member($1,'a@example.com','academy_admin',array['billing'])`, [academy])).toMatch(/what this person may do/);
    expect(await failure(owner, `select add_team_member($1,'a@example.com','academy_admin',array['fees'],'X')`, [academy])).toMatch(/between 2 and 40/);
  });
  it("refuses an academy that is not open", async () => {
    await su(`update academies set status = 'pending' where id = $1`, [academy]);
    expect(await failure(owner, `select add_team_member($1,'later@example.com','instructor')`, [academy])).toMatch(/not open yet/);
    await su(`update academies set status = 'active' where id = $1`, [academy]);
  });
});

describe("the teacher limit of the plan", () => {
  it("stops a direct add at once, and leaves a held place waiting when the limit is reached by sign-in", async () => {
    const existing = Number((await su(`select count(*)::int n from memberships where academy_id=$1 and role='instructor' and status='active'`, [academy]))[0].n);
    await su(`update academy_plans set max_teachers = $1 where code = 'starter'`, [existing + 1]);
    await userWithEmail("fits@example.com");
    expect((await add(owner, "fits@example.com"))[0].r).toBe("joined");

    await userWithEmail("toomany@example.com");
    expect(await failure(owner, `select add_team_member($1,'toomany@example.com','instructor')`, [academy])).toMatch(/plan allows/);

    await add(owner, "waits@example.com");
    const id = await userWithEmail("waits@example.com");
    expect((await q(id, `select claim_team_invites() n`))[0].n).toBe(0);
    expect((await openRows("waits@example.com"))[0].status).toBe("pending");

    await su(`update academy_plans set max_teachers = $1 where code = 'starter'`, [existing + 5]);
    expect((await q(id, `select claim_team_invites() n`))[0].n).toBe(1);
  });
});

describe("the record of who did what", () => {
  it("is written for an add, a held place and a first sign-in", async () => {
    const actions = (await su(`select distinct action from audit_logs where academy_id=$1 and action like 'academy.team_%'`, [academy])).map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(["academy.team_added", "academy.team_waiting", "academy.team_joined"]));
  });
});
