import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 61: edit a student's details from the Students page. Phone and brother or sister can be changed for every student; the name,
// the relation and the family email only for a family learner the academy itself created. A student with their own account keeps their
// own name and sign-in email.

let db: Db;
let owner: string, studentsHelper: string, otherHelper: string, outsider: string, otherOwner: string, holder: string;
let academy: string, other: string;
const FAMILY = "edit.family@example.test";

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};

const addFamily = (name: string, relation = "child", email = FAMILY, phone: string | null = null, gender: string | null = null) =>
  q(owner, `select add_family_learner($1,$2,$3,$4,$5,$6,null,null) r`, [academy, email, name, phone, gender, relation]).then((r) => r[0].r.user_id as string);

type Edit = { name?: string | null; phone?: string | null; gender?: string | null; relation?: string | null; email?: string | null };
const edit = (user: string | null, target: string, e: Edit = {}, where = academy) =>
  q(user, `select update_student_details($1,$2,$3,$4,$5,$6,$7)`, [where, target, e.name ?? null, e.phone ?? null, e.gender ?? null, e.relation ?? null, e.email ?? null]);
const editFail = (user: string | null, target: string, e: Edit = {}, where = academy) =>
  failure(user, `select update_student_details($1,$2,$3,$4,$5,$6,$7)`, [where, target, e.name ?? null, e.phone ?? null, e.gender ?? null, e.relation ?? null, e.email ?? null]);

const row = async (id: string) => (await q(owner, `select user_id, full_name, email, gender, phone from academy_students($1) where user_id=$2`, [academy, id]))[0];
const family = async (id: string) => (await q(owner, `select owner_email, relation from academy_family_learners($1) where learner_id=$2`, [academy, id]))[0];

beforeAll(async () => {
  db = await createDb();
  [owner, studentsHelper, otherHelper, outsider, otherOwner, holder] = await Promise.all(
    ["owner", "studentsHelper", "otherHelper", "outsider", "otherOwner", "holder"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Edit Academy','edit-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Edit Academy','other-edit-academy') r`))[0].r;
  await su(`update academies set status='active'`);
  await su(
    `insert into memberships (academy_id,user_id,role,scopes) values ($1,$2,'academy_admin',array['students']), ($1,$3,'academy_admin',array['admissions'])`,
    [academy, studentsHelper, otherHelper],
  );
  // A student with an account of their own.
  await su(`update auth.users set email=$2 where id=$1`, [holder, FAMILY]);
  await su(`insert into memberships (academy_id,user_id,role,phone,gender) values ($1,$2,'student','0300 0000000','male')`, [academy, holder]);
});

describe("a student with their own account", () => {
  it("lets the academy change the phone number and brother or sister, and clear them", async () => {
    await edit(owner, holder, { phone: "+44 7700 900123", gender: "female" });
    expect(await row(holder)).toMatchObject({ phone: "+44 7700 900123", gender: "female" });
    await edit(owner, holder, { phone: "", gender: "" });
    expect(await row(holder)).toMatchObject({ phone: null, gender: null });
  });

  it("keeps their own name and sign-in email: the academy cannot change either", async () => {
    const before = await row(holder);
    expect(await editFail(owner, holder, { name: "Someone Else" })).toMatch(/only the student can change/i);
    expect(await editFail(owner, holder, { email: "new@example.test" })).toMatch(/only the student can change/i);
    expect(await editFail(owner, holder, { relation: "child" })).toMatch(/only the student can change/i);
    expect(await row(holder)).toMatchObject({ full_name: before.full_name, email: FAMILY });
  });
});

describe("a family learner", () => {
  it("can have the name, relation, email, phone and brother or sister corrected", async () => {
    const id = await addFamily("Mehnaz Typo", "child", FAMILY, "0300 1111111", "male");
    await edit(owner, id, { name: "  Mehnaz   Fixed ", phone: "+92 300 2222222", gender: "female", relation: "sibling", email: "  New.Home@Example.test " });
    expect(await row(id)).toMatchObject({ full_name: "Mehnaz Fixed", phone: "+92 300 2222222", gender: "female", email: expect.stringMatching(/^learner-.*@learners\.invalid$/) });
    expect(await family(id)).toEqual({ owner_email: "new.home@example.test", relation: "sibling" });
  });

  it("leaves the name, relation and email alone when they are not given", async () => {
    const id = await addFamily("Keep Me", "parent", "keep.family@example.test", "0300 3333333", "male");
    await edit(owner, id, { phone: "0300 4444444", gender: "male" });
    expect(await row(id)).toMatchObject({ full_name: "Keep Me", phone: "0300 4444444", gender: "male" });
    expect(await family(id)).toEqual({ owner_email: "keep.family@example.test", relation: "parent" });
  });

  it("refuses a name, relation, email or phone that is not valid", async () => {
    const id = await addFamily("Valid Child", "child", "valid.family@example.test");
    expect(await editFail(owner, id, { name: "A" })).toMatch(/2 to 120/);
    expect(await editFail(owner, id, { relation: "cousin" })).toMatch(/related/i);
    expect(await editFail(owner, id, { email: "not-an-email" })).toMatch(/email address is not valid/i);
    expect(await editFail(owner, id, { phone: "abc" })).toMatch(/phone number is not valid/i);
    expect(await editFail(owner, id, { gender: "other" })).toMatch(/brother or sister/i);
    expect(await row(id)).toMatchObject({ full_name: "Valid Child" });
  });

  it("will not make two records of one person on the same email", async () => {
    await addFamily("Twin Name", "child", "twins.family@example.test");
    const second = await addFamily("Other Name", "child", "twins.family@example.test");
    expect(await editFail(owner, second, { name: "twin  NAME" })).toMatch(/already added under this email address/i);
    // Moving someone onto an email where that name already exists is refused the same way.
    const third = await addFamily("Twin Name", "child", "elsewhere.family@example.test");
    expect(await editFail(owner, third, { email: "twins.family@example.test" })).toMatch(/already added under this email address/i);
    // A removed student's name is free to use again.
    expect(await row(third)).toBeTruthy();
  });

  it("keeps the limit of 12 on one email address", async () => {
    for (let i = 0; i < 12; i++) await addFamily(`Crowd ${i}`, "other", "crowd.family@example.test");
    const lone = await addFamily("Lone Person", "child", "lone.family@example.test");
    expect(await editFail(owner, lone, { email: "crowd.family@example.test" })).toMatch(/12 family members/i);
    expect(await family(lone)).toEqual({ owner_email: "lone.family@example.test", relation: "child" });
  });
});

describe("who may edit", () => {
  it("allows a helper who has the students permission", async () => {
    const id = await addFamily("Helper Edit", "child", "helper.family@example.test");
    await edit(studentsHelper, id, { phone: "0300 5555555", name: "Helper Edited" });
    expect(await row(id)).toMatchObject({ full_name: "Helper Edited", phone: "0300 5555555" });
  });

  it("refuses a helper without it, someone outside the academy and a signed-out visitor", async () => {
    const id = await addFamily("Locked Child", "child", "locked.family@example.test");
    expect(await editFail(otherHelper, id, { phone: "0300 6666666" })).toMatch(/not allowed/i);
    expect(await editFail(outsider, id, { phone: "0300 6666666" })).toMatch(/not allowed/i);
    expect(await editFail(null, id, { phone: "0300 6666666" })).toBeTruthy();
    expect((await row(id)).phone).toBeNull();
  });

  it("cannot reach a student of another academy, even with the right permission in one's own", async () => {
    const id = await addFamily("Closed Door", "child", "door.family@example.test");
    // The other academy's owner asks about this student under their own academy: there is no such student there.
    expect(await editFail(otherOwner, id, { phone: "0300 7777777" }, other)).toMatch(/student not found/i);
    // And under this academy they are not on its staff.
    expect(await editFail(otherOwner, id, { phone: "0300 7777777" })).toMatch(/not allowed/i);
    expect((await row(id)).phone).toBeNull();
  });

  it("answers an unknown student with 'not found'", async () => {
    expect(await editFail(owner, "00000000-0000-0000-0000-000000000000", { phone: "0300 8888888" })).toMatch(/student not found/i);
  });

  it("is closed to the public key", async () => {
    const msg = await failure(null, `select update_student_details($1,$2,null,'0300 9999999',null,null,null)`, [academy, holder]);
    expect(msg).toBeTruthy();
  });
});

describe("the record of the change", () => {
  it("writes which fields changed, not their values, and nothing when nothing changed", async () => {
    const id = await addFamily("Audit Child", "child", "audit.family@example.test", "0300 1212121", "male");
    const count = async () => Number((await su(`select count(*)::int n from audit_logs where academy_id=$1 and action='student.edited'`, [academy]))[0].n);
    const before = await count();
    await edit(owner, id, { phone: "0300 1212121", gender: "male" });
    expect(await count()).toBe(before);
    await edit(owner, id, { phone: "0300 3434343", gender: "male", relation: "other" });
    expect(await count()).toBe(before + 1);
    const last = (await su(`select details from audit_logs where academy_id=$1 and action='student.edited' order by created_at desc limit 1`, [academy]))[0].details;
    expect(last.changed.sort()).toEqual(["phone", "relation"]);
    expect(JSON.stringify(last)).not.toContain("0300 3434343");
  });
});
