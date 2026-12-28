import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

let db: Db;
let owner: string, fullAdmin: string, feesHelper: string, multiHelper: string, teacher: string, otherOwner: string, stranger: string, paused: string;
let academy: string, other: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const can = async (user: string | null, scope: string) => (await q(user, `select has_scope($1,$2) ok`, [academy, scope]))[0].ok as boolean;

beforeAll(async () => {
  db = await createDb();
  [owner, fullAdmin, feesHelper, multiHelper, teacher, otherOwner, stranger, paused] = await Promise.all(
    ["owner", "fullAdmin", "feesHelper", "multiHelper", "teacher", "otherOwner", "stranger", "paused"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Scoped Academy','scoped-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Academy','other-academy') r`))[0].r;
  await db.exec(`update academies set status='active'`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes,staff_title,status) values
       ($1,$2,'academy_admin',null,null,'active'),
       ($1,$3,'academy_admin',array['fees'],'Accountant','active'),
       ($1,$4,'academy_admin',array['admissions','students','classes'],'Assistant','active'),
       ($1,$5,'instructor',null,null,'active'),
       ($1,$6,'academy_admin',array['fees'],null,'suspended')`,
    [academy, fullAdmin, feesHelper, multiHelper, teacher, paused],
  );
});

describe("scope values", () => {
  it("accept only the known areas, never an empty list", async () => {
    const attempt = (scopes: string) =>
      db.query(`insert into memberships (academy_id,user_id,role,scopes) values ($1,$2,'academy_admin',${scopes})`, [other, stranger]);
    await expect(attempt(`array['billing']`)).rejects.toThrow();
    await expect(attempt(`array['fees','branding']`)).rejects.toThrow();
    await expect(attempt(`'{}'::text[]`)).rejects.toThrow();
  });

  it("keep the staff title short", async () => {
    await expect(
      db.query(`insert into memberships (academy_id,user_id,role,staff_title) values ($1,$2,'academy_admin',$3)`, [other, stranger, "x".repeat(41)]),
    ).rejects.toThrow();
    await expect(
      db.query(`insert into memberships (academy_id,user_id,role,staff_title) values ($1,$2,'academy_admin','A')`, [other, stranger]),
    ).rejects.toThrow();
  });
});

describe("has_scope", () => {
  it("the owner and a full administrator hold every scope", async () => {
    for (const s of ["students", "admissions", "classes", "fees", "announcements"]) {
      expect(await can(owner, s), `owner ${s}`).toBe(true);
      expect(await can(fullAdmin, s), `admin ${s}`).toBe(true);
    }
  });

  it("a limited helper holds only the scopes they were given", async () => {
    expect(await can(feesHelper, "fees")).toBe(true);
    expect(await can(feesHelper, "classes")).toBe(false);
    expect(await can(feesHelper, "students")).toBe(false);
    expect(await can(multiHelper, "admissions")).toBe(true);
    expect(await can(multiHelper, "students")).toBe(true);
    expect(await can(multiHelper, "classes")).toBe(true);
    expect(await can(multiHelper, "fees")).toBe(false);
    expect(await can(multiHelper, "announcements")).toBe(false);
  });

  it("a teacher, a suspended helper, another academy's owner, a stranger and a visitor hold none", async () => {
    for (const u of [teacher, paused, otherOwner, stranger, null]) {
      expect(await can(u, "fees"), String(u)).toBe(false);
      expect(await can(u, "classes"), String(u)).toBe(false);
    }
  });

  it("an unknown scope name is simply false", async () => {
    expect(await can(feesHelper, "billing")).toBe(false);
  });
});

describe("old staff checks", () => {
  const staff = async (u: string) => (await q(u, `select is_academy_staff($1) s, is_academy_teacher($1) t`, [academy]))[0] as { s: boolean; t: boolean };

  it("the owner and a full administrator are unchanged", async () => {
    expect(await staff(owner)).toEqual({ s: true, t: true });
    expect(await staff(fullAdmin)).toEqual({ s: true, t: true });
  });

  it("a limited helper is neither staff nor a teacher, so no earlier area opens up", async () => {
    expect(await staff(feesHelper)).toEqual({ s: false, t: false });
    expect(await staff(multiHelper)).toEqual({ s: false, t: false });
  });

  it("a teacher is still a teacher but not staff", async () => {
    expect(await staff(teacher)).toEqual({ s: false, t: true });
  });

  it("a limited helper cannot edit the academy, add members or draft courses", async () => {
    expect(await q(feesHelper, `update academies set name='Taken' where id=$1 returning id`, [academy])).toHaveLength(0);
    expect(await failure(feesHelper, `insert into memberships (academy_id,user_id,role) values ('${academy}','${stranger}','student')`)).toMatch(/row-level security/);
    expect(await failure(feesHelper, `insert into courses (academy_id,slug,title,created_by) values ('${academy}','sneak','Sneak','${feesHelper}')`)).toMatch(/row-level security/);
    expect(await q(feesHelper, `select * from memberships where academy_id=$1 and user_id<>$2`, [academy, feesHelper])).toHaveLength(0);
  });

  it("a full administrator still edits the academy and adds students", async () => {
    expect(await q(fullAdmin, `update academies set tagline='Hello' where id=$1 returning id`, [academy])).toHaveLength(1);
    expect(await failure(fullAdmin, `insert into memberships (academy_id,user_id,role) values ('${academy}','${stranger}','student')`)).toBeNull();
    await db.query(`delete from memberships where academy_id=$1 and user_id=$2`, [academy, stranger]);
  });
});

describe("no self-promotion", () => {
  it("a limited helper cannot widen or clear their own scopes", async () => {
    expect(await q(feesHelper, `update memberships set scopes=null where user_id=$1 returning id`, [feesHelper])).toHaveLength(0);
    expect(await q(feesHelper, `update memberships set scopes=array['fees','students'] where user_id=$1 returning id`, [feesHelper])).toHaveLength(0);
    expect(await can(feesHelper, "students")).toBe(false);
  });

  it("a full administrator cannot change another administrator's scopes; only the owner can", async () => {
    expect(await failure(fullAdmin, `update memberships set scopes=array['fees','students'] where user_id='${feesHelper}'`)).toMatch(/row-level security/);
    expect(await can(feesHelper, "students")).toBe(false);
    expect(await q(owner, `update memberships set scopes=array['fees','students'] where user_id=$1 returning id`, [feesHelper])).toHaveLength(1);
    expect(await can(feesHelper, "students")).toBe(true);
    await db.query(`update memberships set scopes=array['fees'] where user_id=$1`, [feesHelper]);
  });
});

describe("my_academy_access", () => {
  it("reports full access for the owner and a full administrator", async () => {
    const o = (await q(owner, `select my_academy_access($1) a`, [academy]))[0].a;
    expect(o).toMatchObject({ role: "academy_owner", full: true });
    const a = (await q(fullAdmin, `select my_academy_access($1) a`, [academy]))[0].a;
    expect(a).toMatchObject({ role: "academy_admin", full: true, scopes: null });
  });

  it("reports the scopes and title of a limited helper", async () => {
    const a = (await q(feesHelper, `select my_academy_access($1) a`, [academy]))[0].a;
    expect(a).toEqual({ role: "academy_admin", full: false, scopes: ["fees"], title: "Accountant" });
  });

  it("reports nothing for teachers, suspended helpers, strangers and other academies", async () => {
    for (const u of [teacher, paused, stranger, otherOwner]) {
      expect((await q(u, `select my_academy_access($1) a`, [academy]))[0].a, String(u)).toBeNull();
    }
  });

  it("is closed to visitors who are not signed in", async () => {
    expect(await failure(null, `select my_academy_access($1)`, [academy])).toMatch(/permission denied/);
  });
});
