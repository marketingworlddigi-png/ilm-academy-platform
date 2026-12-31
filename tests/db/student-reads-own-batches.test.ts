import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// The course cards on a student's page read the course of the batches the student is in straight from academy_batches.
// This pins the premise: row-level security shows a student their own batches, with the course, and nobody else's.

let db: Db;
let owner: string, academy: string, sarf: string, nahw: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];

const batch = (name: string, course: string | null) =>
  q(owner, `select save_batch(p_academy=>$1,p_name=>$2,p_course=>$3,p_teacher=>null,p_capacity=>null,p_status=>'open',p_auto_fill=>false) id`, [academy, name, course])
    .then((r) => r[0].id as string);
const pupil = async (name: string) => {
  const id = await newUser(db, name);
  await su(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student','active')`, [academy, id]);
  return id;
};

beforeAll(async () => {
  db = await createDb();
  owner = await newUser(db, "owner");
  academy = (await q(owner, `select register_academy('Read Academy','read-academy') r`))[0].r;
  await su(`update academies set status='active'`);
  sarf = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'sarf','Sarf Basics',$2) returning id`, [academy, owner]))[0].id;
  nahw = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'nahw','Nahw',$2) returning id`, [academy, owner]))[0].id;
});

describe("a student reading academy_batches", () => {
  it("sees the course of each batch they are in, and only those batches", async () => {
    const inSarf = await batch("Sarf Evening", sarf), inNahw = await batch("Nahw Morning", nahw), elsewhere = await batch("Sarf Weekend", sarf);
    const s = await pupil("Aisha"), other = await pupil("Maryam");
    await q(owner, `select add_batch_students($1,$2::uuid[])`, [inSarf, [s]]);
    await q(owner, `select add_batch_students($1,$2::uuid[])`, [inNahw, [s]]);
    await q(owner, `select add_batch_students($1,$2::uuid[])`, [elsewhere, [other]]);

    const rows = await q(s, `select id, course_id from academy_batches order by name`);
    expect(rows).toEqual([{ id: inNahw, course_id: nahw }, { id: inSarf, course_id: sarf }]);
    expect(rows.map((r) => r.id)).not.toContain(elsewhere);
  });

  it("sees nothing when they are enrolled in a course but in no batch", async () => {
    const s = await pupil("Zainab");
    await su(`select enroll_user($1,$2)`, [sarf, s]);
    expect(await q(s, `select id from academy_batches`)).toEqual([]);
    expect((await q(s, `select * from my_batches($1)`, [academy]))).toEqual([]);
  });

  it("reads a batch that has no course with an empty course", async () => {
    const free = await batch("Open Circle", null), s = await pupil("Hafsa");
    await q(owner, `select add_batch_students($1,$2::uuid[])`, [free, [s]]);
    expect(await q(s, `select id, course_id from academy_batches`)).toEqual([{ id: free, course_id: null }]);
  });
});
