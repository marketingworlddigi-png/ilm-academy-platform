import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 67: adding a student to a batch also enrols them in the batch's course, and a student can read their own batches.

let db: Db;
let owner: string, classesAdmin: string, studentsAdmin: string, otherOwner: string, teacher: string;
let academy: string, other: string, sarf: string, nahw: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};

const saveBatch = (args: Record<string, unknown> = {}) => {
  const a = { name: "Batch", course: sarf, teacher: null, capacity: null, status: "open", auto: false, ...args };
  return q(owner, `select save_batch(p_academy=>$1,p_name=>$2,p_course=>$3,p_teacher=>$4,p_capacity=>$5,p_status=>$6,p_auto_fill=>$7) id`,
    [academy, a.name, a.course, a.teacher, a.capacity, a.status, a.auto]).then((r) => r[0].id as string);
};

let nextStudent = 0;
const student = async (name = `Pupil ${nextStudent++}`, inAcademy = academy) => {
  const id = await newUser(db, name);
  await su(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student','active')`, [inAcademy, id]);
  return id;
};
const add = (user: string | null, batch: string, who: string[]) => q(user, `select add_batch_students($1,$2::uuid[]) n`, [batch, who]);
const enrolment = async (who: string, course: string) =>
  (await su(`select status from enrollments where user_id=$1 and course_id=$2`, [who, course])).map((r) => r.status as string);
const inBatch = async (who: string) =>
  (await su(`select batch_id from batch_students where student_id=$1 and status='active'`, [who])).map((r) => r.batch_id as string);
const mine = (who: string, inAcademy = academy) => q(who, `select * from my_batches($1)`, [inAcademy]);
const reset = async () => {
  await su(`delete from class_sessions`);
  await su(`delete from batch_students`);
  await su(`delete from academy_batches`);
  await su(`delete from enrollments`);
  await su(`update courses set seats = null, deleted_at = null`);
};

beforeAll(async () => {
  db = await createDb();
  [owner, classesAdmin, studentsAdmin, otherOwner, teacher] = await Promise.all(
    ["owner", "classesAdmin", "studentsAdmin", "otherOwner", "Ustadh One"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Add Academy','add-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Add Academy','other-add-academy') r`))[0].r;
  await su(`update academies set status='active'`);
  await su(
    `insert into memberships (academy_id,user_id,role,scopes) values ($1,$2,'academy_admin',array['classes']), ($1,$3,'academy_admin',array['students']), ($1,$4,'instructor',null)`,
    [academy, classesAdmin, studentsAdmin, teacher],
  );
  sarf = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'sarf','Sarf Basics',$2) returning id`, [academy, owner]))[0].id;
  nahw = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'nahw','Nahw',$2) returning id`, [academy, owner]))[0].id;
});

describe("add_batch_students enrols the student in the batch's course", () => {
  it("enrols a student who was in no course and puts them in the batch", async () => {
    await reset();
    const b = await saveBatch(), s = await student();
    expect((await add(owner, b, [s]))[0].n).toBe(1);
    expect(await enrolment(s, sarf)).toEqual(["active"]);
    expect(await inBatch(s)).toEqual([b]);
  });

  it("enrols everyone ticked, in one go", async () => {
    await reset();
    const b = await saveBatch(), s1 = await student(), s2 = await student(), s3 = await student();
    expect((await add(owner, b, [s1, s2, s3]))[0].n).toBe(3);
    for (const s of [s1, s2, s3]) expect(await enrolment(s, sarf)).toEqual(["active"]);
  });

  it("leaves a student who is already enrolled with exactly one enrolment", async () => {
    await reset();
    const b = await saveBatch(), s = await student();
    await q(owner, `select place_student($1,$2,$3,null)`, [academy, s, sarf]);
    await add(owner, b, [s]);
    expect(await enrolment(s, sarf)).toEqual(["active"]);
    expect(await inBatch(s)).toEqual([b]);
  });

  it("keeps the batch the academy chose even when another batch of the course fills itself", async () => {
    await reset();
    const chosen = await saveBatch({ name: "Chosen" });
    await saveBatch({ name: "Fills itself", auto: true });
    const s = await student();
    await add(owner, chosen, [s]);
    expect(await inBatch(s)).toEqual([chosen]);
  });

  it("does not leave the skip switch on for the next enrolment of the same session", async () => {
    await reset();
    const chosen = await saveBatch({ name: "Chosen" }), auto = await saveBatch({ name: "Fills itself", auto: true });
    const a = await student(), later = await student();
    await add(owner, chosen, [a]);
    await q(owner, `select place_student($1,$2,$3,null)`, [academy, later, sarf]);
    expect(await inBatch(later)).toEqual([auto]);
  });

  it("only enrols in the batch's own course", async () => {
    await reset();
    const b = await saveBatch(), s = await student();
    await add(owner, b, [s]);
    expect(await enrolment(s, nahw)).toEqual([]);
  });

  it("adds a student to a batch with no course and enrols them in nothing", async () => {
    await reset();
    const b = await saveBatch({ course: null }), s = await student();
    expect((await add(owner, b, [s]))[0].n).toBe(1);
    expect(await inBatch(s)).toEqual([b]);
    expect(Number((await su(`select count(*)::int n from enrollments where user_id=$1`, [s]))[0].n)).toBe(0);
  });

  it("adds a student to a batch whose course was deleted, without enrolling them", async () => {
    await reset();
    const b = await saveBatch(), s = await student();
    await su(`update courses set deleted_at = now() where id=$1`, [sarf]);
    expect((await add(owner, b, [s]))[0].n).toBe(1);
    expect(await inBatch(s)).toEqual([b]);
    expect(await enrolment(s, sarf)).toEqual([]);
  });

  it("stops the whole add when someone was removed from the course, and adds nobody", async () => {
    await reset();
    const b = await saveBatch(), fine = await student(), gone = await student();
    await q(owner, `select place_student($1,$2,$3,null)`, [academy, gone, sarf]);
    await su(`update enrollments set status='removed' where user_id=$1 and course_id=$2`, [gone, sarf]);
    expect(await failure(owner, `select add_batch_students($1,$2::uuid[])`, [b, [fine, gone]])).toMatch(/removed from this course earlier/);
    expect(await inBatch(fine)).toEqual([]);
    expect(await enrolment(fine, sarf)).toEqual([]);
    expect(await enrolment(gone, sarf)).toEqual(["removed"]);
  });

  it("stops the whole add when the course is full, and adds nobody", async () => {
    await reset();
    await su(`update courses set seats = 1 where id=$1`, [sarf]);
    const b = await saveBatch(), s1 = await student(), s2 = await student();
    expect(await failure(owner, `select add_batch_students($1,$2::uuid[])`, [b, [s1, s2]])).toMatch(/course is full/);
    expect(await inBatch(s1)).toEqual([]);
    expect(await enrolment(s1, sarf)).toEqual([]);
  });

  it("still enforces the batch limit, and enrols nobody when it is over", async () => {
    await reset();
    const b = await saveBatch({ capacity: 1 }), s1 = await student(), s2 = await student();
    expect(await failure(owner, `select add_batch_students($1,$2::uuid[])`, [b, [s1, s2]])).toMatch(/room for 1 more/);
    expect(await enrolment(s1, sarf)).toEqual([]);
  });

  it("still refuses an archived batch and someone who is not an active student", async () => {
    await reset();
    const archived = await saveBatch({ status: "archived" }), open = await saveBatch({ name: "Open" }), s = await student();
    expect(await failure(owner, `select add_batch_students($1,$2::uuid[])`, [archived, [s]])).toMatch(/archived/);
    expect(await failure(owner, `select add_batch_students($1,$2::uuid[])`, [open, [teacher]])).toMatch(/active students/);
    expect(await enrolment(s, sarf)).toEqual([]);
  });

  it("still needs the classes scope, and never reaches another academy's batch", async () => {
    await reset();
    const b = await saveBatch(), s = await student();
    expect(await failure(studentsAdmin, `select add_batch_students($1,$2::uuid[])`, [b, [s]])).toMatch(/Batch not found/);
    expect(await failure(otherOwner, `select add_batch_students($1,$2::uuid[])`, [b, [s]])).toMatch(/Batch not found/);
    expect(await failure(null, `select add_batch_students($1,$2::uuid[])`, [b, [s]])).toMatch(/permission denied/);
    expect(await enrolment(s, sarf)).toEqual([]);
    expect((await add(classesAdmin, b, [s]))[0].n).toBe(1);
    expect(await enrolment(s, sarf)).toEqual(["active"]);
  });

  it("writes whether the course was enrolled into the audit log", async () => {
    await reset();
    const b = await saveBatch(), plain = await saveBatch({ name: "Plain", course: null }), s = await student(), t = await student();
    await add(owner, b, [s]);
    await add(owner, plain, [t]);
    const rows = await su(`select entity_id, details from audit_logs where action='batch.students_added' order by created_at`);
    expect(rows.find((r) => r.entity_id === b)?.details).toMatchObject({ added: 1, enrolled_in_course: true });
    expect(rows.find((r) => r.entity_id === plain)?.details).toMatchObject({ added: 1, enrolled_in_course: false });
  });
});

describe("my_batches", () => {
  it("shows a student their batch, its course and its teacher", async () => {
    await reset();
    const b = await saveBatch({ name: "Evening", teacher }), s = await student();
    await add(owner, b, [s]);
    const rows = await mine(s);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ batch_id: b, batch_name: "Evening", course_title: "Sarf Basics", teacher_name: "Ustadh One", next_class: null });
  });

  it("gives no teacher name when the batch has none, and no course title when it has none", async () => {
    await reset();
    const b = await saveBatch({ name: "Open circle", course: null }), s = await student();
    await add(owner, b, [s]);
    expect((await mine(s))[0]).toMatchObject({ batch_name: "Open circle", course_title: null, teacher_name: null });
  });

  it("shows the time of the next class that has not finished, and ignores held and cancelled ones", async () => {
    await reset();
    const b = await saveBatch({ teacher }), s = await student();
    await add(owner, b, [s]);
    const at = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
    const ins = (title: string, from: number, status: string) =>
      su(`insert into class_sessions (academy_id,batch_id,title,starts_at,ends_at,status) values ($1,$2,$3,$4,$5,$6)`,
        [academy, b, title, at(from), at(from + 0.5), status]);
    await ins("Past", -5, "scheduled");
    await ins("Cancelled", 2, "cancelled");
    await ins("Held", 3, "held");
    await ins("Later", 30, "scheduled");
    await ins("Soon", 24, "scheduled");
    const next = new Date((await mine(s))[0].next_class).getTime();
    expect(Math.abs(next - (Date.now() + 24 * 3600_000))).toBeLessThan(60_000);
  });

  it("lists only the signed-in student's own batches, in order", async () => {
    await reset();
    const b1 = await saveBatch({ name: "B batch" }), b2 = await saveBatch({ name: "A batch", course: nahw }), b3 = await saveBatch({ name: "Not mine" });
    const me = await student(), someone = await student();
    await add(owner, b1, [me]); await add(owner, b2, [me]); await add(owner, b3, [someone]);
    expect((await mine(me)).map((r) => r.batch_name)).toEqual(["A batch", "B batch"]);
    expect((await mine(someone)).map((r) => r.batch_name)).toEqual(["Not mine"]);
  });

  it("hides an archived batch and a batch the student has left", async () => {
    await reset();
    const keep = await saveBatch({ name: "Keep" }), gone = await saveBatch({ name: "Gone" }), old = await saveBatch({ name: "Old" });
    const s = await student();
    await add(owner, keep, [s]); await add(owner, gone, [s]); await add(owner, old, [s]);
    await q(owner, `select remove_batch_student($1,$2)`, [gone, s]);
    await q(owner, `select save_batch(p_academy=>$1,p_id=>$2,p_name=>'Old',p_course=>$3,p_status=>'archived')`, [academy, old, sarf]);
    expect((await mine(s)).map((r) => r.batch_name)).toEqual(["Keep"]);
  });

  it("returns nothing to someone who is not a student of that academy, and refuses a visitor who is signed out", async () => {
    await reset();
    const b = await saveBatch(), s = await student();
    await add(owner, b, [s]);
    expect(await mine(teacher)).toEqual([]);
    expect(await mine(owner)).toEqual([]);
    const outsider = await student("Outsider", other);
    expect(await mine(outsider)).toEqual([]);
    expect(await mine(outsider, academy)).toEqual([]);
    expect(await failure(null, `select * from my_batches($1)`, [academy])).toMatch(/permission denied/);
  });

  it("returns nothing once the student's membership is suspended", async () => {
    await reset();
    const b = await saveBatch(), s = await student();
    await add(owner, b, [s]);
    await su(`update memberships set status='suspended' where user_id=$1 and academy_id=$2`, [s, academy]);
    expect(await mine(s)).toEqual([]);
  });
});
