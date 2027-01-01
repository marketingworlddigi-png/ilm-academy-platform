import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 69: students who were put in a batch before migration 67 are enrolled in the batch's course, once, and nobody else is touched.

let db: Db;
let owner: string, otherOwner: string;
let academy: string, other: string, qaida: string, nazra: string, otherCourse: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];

let nextStudent = 0;
const student = async (inAcademy = academy, status = "active") => {
  const id = await newUser(db, `Pupil ${nextStudent++}`);
  await su(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student',$3)`, [inAcademy, id, status]);
  return id;
};
const batch = async (course: string | null, opts: { status?: string; auto?: boolean; inAcademy?: string } = {}) =>
  (await su(
    `insert into academy_batches (academy_id,course_id,name,status,auto_fill,created_by) values ($1,$2,$3,$4,$5,$6) returning id`,
    [opts.inAcademy ?? academy, course, `Batch ${nextStudent++}`, opts.status ?? "open", opts.auto ?? false, owner],
  ))[0].id as string;
// The state the old "Add students" box left behind: on the roster, never enrolled in the course.
const rosterOnly = (b: string, s: string, inAcademy = academy, status = "active") =>
  su(`insert into batch_students (batch_id,student_id,academy_id,status) values ($1,$2,$3,$4)`, [b, s, inAcademy, status]);
const repair = async (p: string | null = null) => (await su(`select * from repair_batch_enrollments($1)`, [p]))[0] as { enrolled: number; left_alone: number };
const enrolment = async (who: string, course: string) =>
  (await su(`select status from enrollments where user_id=$1 and course_id=$2`, [who, course])).map((r) => r.status as string);
const activeBatches = async (who: string) =>
  (await su(`select batch_id from batch_students where student_id=$1 and status='active'`, [who])).map((r) => r.batch_id as string);
const reset = async () => {
  await su(`delete from class_sessions`);
  await su(`delete from batch_students`);
  await su(`delete from academy_batches`);
  await su(`delete from enrollments`);
  await su(`update courses set seats = null, deleted_at = null`);
};

beforeAll(async () => {
  db = await createDb();
  [owner, otherOwner] = await Promise.all(["owner", "otherOwner"].map((n) => newUser(db, n)));
  academy = (await q(owner, `select register_academy('Repair Academy','repair-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Repair Academy','other-repair-academy') r`))[0].r;
  await su(`update academies set status='active'`);
  qaida = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'qaida','Noorani Qaida',$2) returning id`, [academy, owner]))[0].id;
  nazra = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'nazra','Nazra',$2) returning id`, [academy, owner]))[0].id;
  otherCourse = (await q(otherOwner, `insert into courses (academy_id,slug,title,created_by) values ($1,'other','Other',$2) returning id`, [other, otherOwner]))[0].id;
});

const enrolledNumber = async (course: string) =>
  (await q(owner, `select enrolled from academy_course_stats($1) where course_id=$2`, [academy, course]))[0].enrolled as number;

describe("the repair", () => {
  it("enrols students who are in a batch but not in its course, and the Courses screen number follows", async () => {
    await reset();
    const b = await batch(qaida), s1 = await student(), s2 = await student(), s3 = await student();
    await su(`select enroll_user($1,$2)`, [qaida, s1]);       // one of the three got in the proper way
    await rosterOnly(b, s2); await rosterOnly(b, s3);
    await rosterOnly(b, s1);
    expect(await enrolledNumber(qaida)).toBe(1);

    expect(await repair(academy)).toEqual({ enrolled: 2, left_alone: 0 });
    expect(await enrolledNumber(qaida)).toBe(3);
    for (const s of [s1, s2, s3]) expect(await enrolment(s, qaida)).toEqual(["active"]);
  });

  it("can be run again: the second run enrols nobody and changes nothing", async () => {
    await reset();
    const b = await batch(qaida), s = await student();
    await rosterOnly(b, s);
    expect(await repair()).toEqual({ enrolled: 1, left_alone: 0 });
    expect(await repair()).toEqual({ enrolled: 0, left_alone: 0 });
    expect(await enrolment(s, qaida)).toEqual(["active"]);
  });

  it("leaves someone who withdrew or was removed from the course exactly as they are", async () => {
    await reset();
    const b = await batch(qaida), gone = await student(), out = await student();
    await rosterOnly(b, gone); await rosterOnly(b, out);
    await su(`insert into enrollments (course_id,user_id,status) values ($1,$2,'removed'), ($1,$3,'withdrawn')`, [qaida, gone, out]);
    expect(await repair()).toEqual({ enrolled: 0, left_alone: 0 });
    expect(await enrolment(gone, qaida)).toEqual(["removed"]);
    expect(await enrolment(out, qaida)).toEqual(["withdrawn"]);
  });

  it("ignores students who left the batch, archived batches, and batches with no course", async () => {
    await reset();
    const open = await batch(qaida), archived = await batch(qaida, { status: "archived" }), plain = await batch(null);
    const left = await student(), inArchived = await student(), inPlain = await student();
    await rosterOnly(open, left, academy, "left"); await rosterOnly(archived, inArchived); await rosterOnly(plain, inPlain);
    expect(await repair()).toEqual({ enrolled: 0, left_alone: 0 });
    expect(await enrolment(left, qaida)).toEqual([]);
    expect(await enrolment(inArchived, qaida)).toEqual([]);
  });

  it("still repairs a finished batch (the students did attend it)", async () => {
    await reset();
    const b = await batch(qaida, { status: "finished" }), s = await student();
    await rosterOnly(b, s);
    expect((await repair()).enrolled).toBe(1);
    expect(await enrolment(s, qaida)).toEqual(["active"]);
  });

  it("skips a course that was deleted", async () => {
    await reset();
    const b = await batch(nazra), s = await student();
    await rosterOnly(b, s);
    await su(`update courses set deleted_at = now() where id = $1`, [nazra]);
    expect(await repair()).toEqual({ enrolled: 0, left_alone: 0 });
    expect(await enrolment(s, nazra)).toEqual([]);
  });

  it("skips one student (course full, or suspended) without stopping the rest", async () => {
    await reset();
    const b = await batch(qaida), s1 = await student(), s2 = await student(), suspended = await student(academy, "suspended");
    await rosterOnly(b, s1); await rosterOnly(b, s2); await rosterOnly(b, suspended);
    await su(`update courses set seats = 1 where id = $1`, [qaida]);
    const r = await repair();
    expect(r.enrolled).toBe(1);
    expect(r.left_alone).toBe(2);
    expect((await su(`select count(*)::int n from enrollments where course_id=$1 and status='active'`, [qaida]))[0].n).toBe(1);
  });

  it("does not move anyone: a student stays in the batch they were in, and an automatic batch does not take them", async () => {
    await reset();
    const mine = await batch(qaida), auto = await batch(qaida, { auto: true }), s = await student();
    await rosterOnly(mine, s);
    await repair();
    expect(await activeBatches(s)).toEqual([mine]);
    expect(await activeBatches(s)).not.toContain(auto);
    expect(await enrolment(s, qaida)).toEqual(["active"]);
  });

  it("can be limited to one academy", async () => {
    await reset();
    const mine = await batch(qaida), theirs = await batch(otherCourse, { inAcademy: other });
    const s1 = await student(), s2 = await student(other);
    await rosterOnly(mine, s1); await rosterOnly(theirs, s2, other);
    expect(await repair(academy)).toEqual({ enrolled: 1, left_alone: 0 });
    expect(await enrolment(s1, qaida)).toEqual(["active"]);
    expect(await enrolment(s2, otherCourse)).toEqual([]);
    expect(await repair(null)).toEqual({ enrolled: 1, left_alone: 0 });
    expect(await enrolment(s2, otherCourse)).toEqual(["active"]);
  });
});

describe("who can run it", () => {
  it("nobody signed in to the site: not the owner, not a student, not the public", async () => {
    await reset();
    const b = await batch(qaida), s = await student();
    await rosterOnly(b, s);
    for (const who of [owner, s, null]) {
      let message = "";
      try { await q(who, `select * from repair_batch_enrollments($1)`, [academy]); } catch (e) { message = (e as Error).message; }
      expect(message).toMatch(/permission denied/i);
    }
    expect(await enrolment(s, qaida)).toEqual([]);
  });
});
