import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Brother or sister is the academy's own note about a student (memberships.gender), kept apart from the student's profile.
// The Students list shows the academy's note first and the student's own profile value when the academy has not said.

let db: Db;
let owner: string, studentsHelper: string, admissionsHelper: string, visitor: string;
let academy: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const account = async (email: string) => (await su(`insert into auth.users (email, raw_user_meta_data) values ($1,'{}'::jsonb) returning id`, [email]))[0].id as string;
const importRows = (who: string | null, rows: unknown[]) =>
  q(who, `select import_students($1,$2::jsonb,null,null) r`, [academy, JSON.stringify(rows)]).then((x) => x[0].r as { joined: number; waiting: number; skipped: number; problems: { reason: string }[] });
const listed = async (user: string) => (await q(owner, `select gender from academy_students($1) where user_id=$2`, [academy, user]))[0]?.gender ?? null;
const noted = async (user: string) => (await su(`select gender from memberships where academy_id=$1 and user_id=$2 and role='student'`, [academy, user]))[0]?.gender ?? null;

beforeAll(async () => {
  db = await createDb();
  [owner, studentsHelper, admissionsHelper, visitor] = await Promise.all(["owner", "studentsHelper", "admissionsHelper", "visitor"].map((n) => newUser(db, n)));
  academy = (await q(owner, `select register_academy('Gender Academy','gender-academy') r`))[0].r;
  await db.exec(`update academies set status='active'`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values ($1,$2,'academy_admin',array['students']), ($1,$3,'academy_admin',array['admissions'])`,
    [academy, studentsHelper, admissionsHelper],
  );
});

describe("adding a student with a brother or sister choice", () => {
  it("saves it on the academy's own record for someone who already has an account", async () => {
    const id = await account("noman@example.test");
    expect(await importRows(owner, [{ name: "Noman Ali", email: "noman@example.test", phone: "", gender: "male" }])).toMatchObject({ joined: 1, skipped: 0 });
    expect(await noted(id)).toBe("male");
    expect(await listed(id)).toBe("male");
  });

  it("accepts any capitals, and leaves it empty when none is given", async () => {
    const a = await account("amina@example.test"), b = await account("bilal@example.test");
    expect(await importRows(owner, [
      { name: "Amina Khan", email: "amina@example.test", phone: "", gender: " FEMALE " },
      { name: "Bilal Khan", email: "bilal@example.test", phone: "" },
    ])).toMatchObject({ joined: 2, skipped: 0 });
    expect(await noted(a)).toBe("female");
    expect(await noted(b)).toBeNull();
    expect(await listed(b)).toBeNull();
  });

  it("skips a row whose gender is neither, and says why, while the other rows still go in", async () => {
    await account("odd@example.test"); const ok = await account("fine@example.test");
    const r = await importRows(owner, [
      { name: "Odd One", email: "odd@example.test", phone: "", gender: "other" },
      { name: "Fine One", email: "fine@example.test", phone: "", gender: "male" },
    ]);
    expect(r).toMatchObject({ joined: 1, skipped: 1 });
    expect(r.problems[0].reason).toMatch(/male or female/);
    expect(await noted(ok)).toBe("male");
  });

  it("does not wipe an earlier choice when the same person is added again without one", async () => {
    const id = await account("keep@example.test");
    await importRows(owner, [{ name: "Keep Me", email: "keep@example.test", phone: "", gender: "female" }]);
    await importRows(owner, [{ name: "Keep Me", email: "keep@example.test", phone: "" }]);
    expect(await noted(id)).toBe("female");
    await importRows(owner, [{ name: "Keep Me", email: "keep@example.test", phone: "", gender: "male" }]);
    expect(await noted(id)).toBe("male");
  });

  it("is carried on the waiting list and applied when they first sign in", async () => {
    expect(await importRows(owner, [{ name: "Late Joiner", email: "late@example.test", phone: "", gender: "female" }])).toMatchObject({ waiting: 1, joined: 0 });
    expect((await su(`select gender from student_preregistrations where email='late@example.test' and status='pending'`))[0].gender).toBe("female");
    // the same person added again with no choice keeps what was said before
    await importRows(owner, [{ name: "Late Joiner", email: "late@example.test", phone: "" }]);
    expect((await su(`select gender from student_preregistrations where email='late@example.test' and status='pending'`))[0].gender).toBe("female");

    const id = await account("late@example.test");
    expect((await q(id, `select claim_student_preregistrations() n`))[0].n).toBe(1);
    expect(await noted(id)).toBe("female");
    expect(await listed(id)).toBe("female");
  });
});

describe("which value the Students list shows", () => {
  it("uses the student's own profile value until the academy says something else", async () => {
    const id = await account("profile@example.test");
    await importRows(owner, [{ name: "Profile Person", email: "profile@example.test", phone: "" }]);
    await su(`update profiles set gender='male' where id=$1`, [id]);
    expect((await su(`select gender from profiles where id=$1`, [id]))[0].gender).toBe("male");
    expect(await listed(id)).toBe("male");

    await q(owner, `select set_student_gender($1,$2,'female')`, [academy, id]);
    expect(await listed(id)).toBe("female");
    // the profile itself is never touched
    expect((await su(`select gender from profiles where id=$1`, [id]))[0].gender).toBe("male");

    await q(owner, `select set_student_gender($1,$2,'')`, [academy, id]);
    expect(await listed(id)).toBe("male");
  });
});

describe("setting brother or sister on an existing student", () => {
  let id: string;
  beforeAll(async () => {
    id = await account("existing@example.test");
    await importRows(owner, [{ name: "Existing Student", email: "existing@example.test", phone: "" }]);
  });

  it("works for the students permission, and can be changed and cleared", async () => {
    expect(await failure(studentsHelper, `select set_student_gender($1,$2,'male')`, [academy, id])).toBeNull();
    expect(await listed(id)).toBe("male");
    expect(await failure(owner, `select set_student_gender($1,$2,'female')`, [academy, id])).toBeNull();
    expect(await listed(id)).toBe("female");
    expect(await failure(owner, `select set_student_gender($1,$2,null)`, [academy, id])).toBeNull();
    expect(await noted(id)).toBeNull();
  });

  it("is refused for a helper without the students permission, and for the student or a stranger", async () => {
    expect(await failure(admissionsHelper, `select set_student_gender($1,$2,'male')`, [academy, id])).toMatch(/Not allowed/);
    expect(await failure(id, `select set_student_gender($1,$2,'male')`, [academy, id])).toMatch(/Not allowed/);
    expect(await failure(visitor, `select set_student_gender($1,$2,'male')`, [academy, id])).toMatch(/Not allowed/);
    expect(await failure(null, `select set_student_gender($1,$2,'male')`, [academy, id])).not.toBeNull();
    expect(await noted(id)).toBeNull();
  });

  it("refuses anything but male, female or empty", async () => {
    expect(await failure(owner, `select set_student_gender($1,$2,'other')`, [academy, id])).toMatch(/brother or sister/i);
    expect(await noted(id)).toBeNull();
  });

  it("says so when the person is not a student of this academy", async () => {
    expect(await failure(owner, `select set_student_gender($1,$2,'male')`, [academy, visitor])).toMatch(/Student not found/);
  });

  it("is written to the audit log", async () => {
    await q(owner, `select set_student_gender($1,$2,'male')`, [academy, id]);
    const log = await su(`select details from audit_logs where academy_id=$1 and action='student.gender_set' order by created_at desc limit 1`, [academy]);
    expect(log[0].details).toMatchObject({ user_id: id, gender: "male" });
  });

  it("cannot be changed by the student themselves", async () => {
    await q(owner, `select set_student_gender($1,$2,'female')`, [academy, id]);
    await q(id, `update memberships set gender='male' where academy_id=$1 and user_id=$2`, [academy, id]).catch(() => null);
    expect(await noted(id)).toBe("female");
  });
});

describe("the helper that applies an import", () => {
  it("is still not callable from a signed-in session, with or without the new argument", async () => {
    const id = await account("direct@example.test");
    expect(await failure(owner, `select apply_student_import($1,$2,null,null,null)`, [academy, id])).toMatch(/permission denied/);
    expect(await failure(owner, `select apply_student_import($1,$2,null,null,null,'male')`, [academy, id])).toMatch(/permission denied/);
  });
});
