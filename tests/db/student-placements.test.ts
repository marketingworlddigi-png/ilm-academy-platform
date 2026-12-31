import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 66: see which course, batch and teacher each student has, and enrol or move a student from one place.

let db: Db;
let owner: string, classesAdmin: string, studentsAdmin: string, otherOwner: string, teacher: string, teacherTwo: string;
let academy: string, other: string, sarf: string, nahw: string, otherCourse: string;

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
/** A student with an active membership, which is what placing needs. */
const student = async (name = `Pupil ${nextStudent++}`, inAcademy = academy) => {
  const id = await newUser(db, name);
  await su(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student','active')`, [inAcademy, id]);
  return id;
};
const place = (user: string | null, who: string, course: string | null, batch: string | null, inAcademy = academy) =>
  q(user, `select place_student($1,$2,$3,$4)`, [inAcademy, who, course, batch]);
const placements = async (user: string | null, inAcademy = academy) =>
  q(user, `select * from academy_student_placements($1)`, [inAcademy]);
const rowsOf = async (who: string) => (await placements(owner)).filter((r) => r.student_id === who);
const activeBatches = async (who: string) =>
  (await su(`select batch_id from batch_students where student_id=$1 and status='active' order by joined_at`, [who])).map((r) => r.batch_id as string);
const enrolled = async (who: string, course: string) =>
  Number((await su(`select count(*)::int n from enrollments where user_id=$1 and course_id=$2 and status='active'`, [who, course]))[0].n) === 1;
const reset = async () => {
  await su(`delete from batch_students`);
  await su(`delete from academy_batches`);
};

beforeAll(async () => {
  db = await createDb();
  [owner, classesAdmin, studentsAdmin, otherOwner, teacher, teacherTwo] = await Promise.all(
    ["owner", "classesAdmin", "studentsAdmin", "otherOwner", "Ustadh One", "Ustadh Two"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Place Academy','place-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Place Academy','other-place-academy') r`))[0].r;
  await su(`update academies set status='active'`);
  await su(
    `insert into memberships (academy_id,user_id,role,scopes) values ($1,$2,'academy_admin',array['classes']), ($1,$3,'academy_admin',array['students']), ($1,$4,'instructor',null), ($1,$5,'instructor',null)`,
    [academy, classesAdmin, studentsAdmin, teacher, teacherTwo],
  );
  sarf = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'sarf','Sarf Basics',$2) returning id`, [academy, owner]))[0].id;
  nahw = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'nahw','Nahw',$2) returning id`, [academy, owner]))[0].id;
  otherCourse = (await q(otherOwner, `insert into courses (academy_id,slug,title,created_by) values ($1,'fiqh','Fiqh',$2) returning id`, [other, otherOwner]))[0].id;
});

describe("who is where", () => {
  it("is readable by the people who open the Students list or the Classes pages, and nobody else", async () => {
    for (const u of [owner, classesAdmin, studentsAdmin]) expect(await failure(u, `select * from academy_student_placements($1)`, [academy]), String(u)).toBeNull();
    for (const u of [teacher, otherOwner]) expect(await failure(u, `select * from academy_student_placements($1)`, [academy]), String(u)).toMatch(/Not allowed/);
    expect(await failure(null, `select * from academy_student_placements($1)`, [academy])).toMatch(/permission denied/);
  });

  it("shows an enrolled student with no batch as a row with an empty batch", async () => {
    await reset();
    const s = await student();
    await su(`select enroll_user($1,$2)`, [sarf, s]);
    const rows = await rowsOf(s);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ course_id: sarf, course_title: "Sarf Basics", batch_id: null, batch_name: null, teacher_id: null, enrolled: true });
  });

  it("shows the batch and its teacher once the student is in one", async () => {
    await reset();
    const b = await saveBatch({ name: "Morning", teacher });
    const s = await student();
    await place(owner, s, null, b);
    const rows = await rowsOf(s);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ course_id: sarf, batch_id: b, batch_name: "Morning", teacher_id: teacher, teacher_name: "Ustadh One", enrolled: true });
  });

  it("shows a batch with no teacher yet, so the gap is visible", async () => {
    await reset();
    const b = await saveBatch({ name: "No teacher yet" });
    const s = await student();
    await place(owner, s, null, b);
    expect((await rowsOf(s))[0]).toMatchObject({ batch_name: "No teacher yet", teacher_id: null, teacher_name: null });
  });

  it("gives one row per course, and one per batch when a student is in two batches of a course", async () => {
    await reset();
    const s = await student();
    await su(`select enroll_user($1,$2)`, [sarf, s]);
    await su(`select enroll_user($1,$2)`, [nahw, s]);
    expect((await rowsOf(s)).map((r) => r.course_title).sort()).toEqual(["Nahw", "Sarf Basics"]);
    const one = await saveBatch({ name: "One" });
    const two = await saveBatch({ name: "Two" });
    // Two batches of one course can only happen through the older "add students" button; the view must not hide either.
    await su(`insert into batch_students (batch_id,student_id,academy_id) values ($1,$3,$4), ($2,$3,$4)`, [one, two, s, academy]);
    const sarfRows = (await rowsOf(s)).filter((r) => r.course_id === sarf);
    expect(sarfRows.map((r) => r.batch_name).sort()).toEqual(["One", "Two"]);
  });

  it("still lists a student who is in a batch of a course they are not enrolled in, and marks it", async () => {
    await reset();
    const b = await saveBatch({ name: "Ahead" });
    const s = await student();
    await su(`insert into batch_students (batch_id,student_id,academy_id) values ($1,$2,$3)`, [b, s, academy]);
    expect((await rowsOf(s))[0]).toMatchObject({ course_id: sarf, batch_name: "Ahead", enrolled: false });
  });

  it("lists a batch that has no course with an empty course", async () => {
    await reset();
    const b = await saveBatch({ name: "General", course: null });
    const s = await student();
    await place(owner, s, null, b);
    expect((await rowsOf(s))[0]).toMatchObject({ course_id: null, course_title: null, batch_name: "General", enrolled: false });
  });

  it("leaves out archived batches and students who left a batch", async () => {
    await reset();
    const archived = await saveBatch({ name: "Old", status: "archived" });
    const live = await saveBatch({ name: "Live" });
    const s = await student();
    const leaver = await student();
    await su(`insert into batch_students (batch_id,student_id,academy_id) values ($1,$2,$3)`, [archived, s, academy]);
    await su(`insert into batch_students (batch_id,student_id,academy_id,status,left_at) values ($1,$2,$3,'left',now())`, [live, leaver, academy]);
    expect(await rowsOf(s)).toHaveLength(0);
    expect(await rowsOf(leaver)).toHaveLength(0);
  });

  it("never shows another academy's students", async () => {
    await reset();
    const mine = await student();
    const theirs = await student("Their pupil", other);
    await su(`select enroll_user($1,$2)`, [sarf, mine]);
    await su(`select enroll_user($1,$2)`, [otherCourse, theirs]);
    const ids = (await placements(owner)).map((r) => r.student_id);
    expect(ids).toContain(mine);
    expect(ids).not.toContain(theirs);
    expect(await failure(owner, `select * from academy_student_placements($1)`, [other])).toMatch(/Not allowed/);
  });
});

describe("placing a student", () => {
  it("enrols a student in a course when only a course is given", async () => {
    await reset();
    const s = await student();
    await place(owner, s, nahw, null);
    expect(await enrolled(s, nahw)).toBe(true);
    expect(await activeBatches(s)).toEqual([]);
  });

  it("lets a batch that fills itself take the student when only a course is given", async () => {
    await reset();
    const b = await saveBatch({ name: "Self filling", auto: true });
    const s = await student();
    await place(studentsAdmin, s, sarf, null);
    expect(await activeBatches(s)).toEqual([b]);
  });

  it("enrols the student in the batch's course and puts them in the batch", async () => {
    await reset();
    const b = await saveBatch({ name: "Nahw evening", course: nahw });
    const s = await student();
    await place(owner, s, null, b);
    expect(await enrolled(s, nahw)).toBe(true);
    expect(await activeBatches(s)).toEqual([b]);
  });

  it("a batch chosen by hand wins over the one that fills itself", async () => {
    await reset();
    const auto = await saveBatch({ name: "Auto", auto: true });
    const chosen = await saveBatch({ name: "Chosen" });
    const s = await student();
    await place(owner, s, sarf, chosen);
    expect(await activeBatches(s)).toEqual([chosen]);
    expect(auto).not.toBe(chosen);
  });

  it("moves a student: the old batch of the same course is left, the new one joined", async () => {
    await reset();
    const a = await saveBatch({ name: "Batch A", teacher });
    const b = await saveBatch({ name: "Batch B", teacher: teacherTwo });
    const s = await student();
    await place(owner, s, null, a);
    await place(classesAdmin, s, null, b);
    expect(await activeBatches(s)).toEqual([b]);
    expect((await su(`select status from batch_students where batch_id=$1 and student_id=$2`, [a, s]))[0].status).toBe("left");
    const rows = await rowsOf(s);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ batch_name: "Batch B", teacher_name: "Ustadh Two" });
  });

  it("does not touch the student's batch in a different course", async () => {
    await reset();
    const sarfBatch = await saveBatch({ name: "Sarf" });
    const nahwBatch = await saveBatch({ name: "Nahw", course: nahw });
    const s = await student();
    await place(owner, s, null, sarfBatch);
    await place(owner, s, null, nahwBatch);
    expect((await activeBatches(s)).sort()).toEqual([sarfBatch, nahwBatch].sort());
  });

  it("does not take the student out of their other batches when the new batch has no course", async () => {
    await reset();
    const sarfBatch = await saveBatch({ name: "Sarf" });
    const general = await saveBatch({ name: "General", course: null });
    const s = await student();
    await place(owner, s, null, sarfBatch);
    await place(owner, s, null, general);
    expect((await activeBatches(s)).sort()).toEqual([sarfBatch, general].sort());
  });

  it("is safe to repeat: no second enrolment, no second place, no changed join date", async () => {
    await reset();
    const b = await saveBatch({ name: "Repeat" });
    const s = await student();
    await place(owner, s, sarf, b);
    const before = (await su(`select joined_at from batch_students where batch_id=$1 and student_id=$2`, [b, s]))[0].joined_at;
    await place(owner, s, sarf, b);
    expect(await activeBatches(s)).toEqual([b]);
    expect((await su(`select count(*)::int n from enrollments where user_id=$1 and course_id=$2`, [s, sarf]))[0].n).toBe(1);
    expect((await su(`select joined_at from batch_students where batch_id=$1 and student_id=$2`, [b, s]))[0].joined_at).toEqual(before);
  });

  it("brings back a student who had left the batch", async () => {
    await reset();
    const b = await saveBatch({ name: "Return" });
    const s = await student();
    await place(owner, s, sarf, b);
    await q(owner, `select remove_batch_student($1,$2)`, [b, s]);
    expect(await activeBatches(s)).toEqual([]);
    await place(owner, s, sarf, b);
    expect(await activeBatches(s)).toEqual([b]);
  });

  it("refuses a full batch with a plain message, and lets a student who is already in it stay", async () => {
    await reset();
    const b = await saveBatch({ name: "Tiny", capacity: 1 });
    const first = await student();
    const second = await student();
    await place(owner, first, null, b);
    expect(await failure(owner, `select place_student($1,$2,null,$3)`, [academy, second, b])).toMatch(/This batch is full/);
    expect(await failure(owner, `select place_student($1,$2,null,$3)`, [academy, first, b])).toBeNull();
    expect(await activeBatches(second)).toEqual([]);
    expect(await enrolled(second, sarf)).toBe(false);
  });

  it("refuses an archived batch, a batch of another course, and a batch or course from another academy", async () => {
    await reset();
    const archived = await saveBatch({ name: "Archived", status: "archived" });
    const nahwBatch = await saveBatch({ name: "Nahw", course: nahw });
    const s = await student();
    expect(await failure(owner, `select place_student($1,$2,null,$3)`, [academy, s, archived])).toMatch(/archived/);
    expect(await failure(owner, `select place_student($1,$2,$3,$4)`, [academy, s, sarf, nahwBatch])).toMatch(/different course/);
    expect(await failure(owner, `select place_student($1,$2,$3,null)`, [academy, s, otherCourse])).toMatch(/Course not found/);
    const theirBatch = (await q(otherOwner, `select save_batch(p_academy=>$1,p_name=>'Theirs')id`, [other]))[0].id;
    expect(await failure(owner, `select place_student($1,$2,null,$3)`, [academy, s, theirBatch])).toMatch(/Batch not found/);
    expect(await failure(owner, `select place_student($1,$2,null,null)`, [academy, s])).toMatch(/Choose a course or a batch/);
  });

  it("only places active students of this academy", async () => {
    await reset();
    const b = await saveBatch({ name: "Members" });
    const outsider = await newUser(db, "Outsider");
    const suspended = await student();
    await su(`update memberships set status='suspended' where user_id=$1`, [suspended]);
    const foreign = await student("Foreign", other);
    for (const who of [outsider, suspended, foreign]) {
      expect(await failure(owner, `select place_student($1,$2,null,$3)`, [academy, who, b]), who).toMatch(/Only active students/);
    }
  });

  it("keeps the seat limit of the course", async () => {
    await reset();
    const small = (await q(owner, `insert into courses (academy_id,slug,title,seats,created_by) values ($1,'small','Small',1,$2) returning id`, [academy, owner]))[0].id;
    const first = await student();
    const second = await student();
    await place(owner, first, small, null);
    expect(await failure(owner, `select place_student($1,$2,$3,null)`, [academy, second, small])).toMatch(/This course is full/);
  });

  it("follows the scope: enrolling alone needs students, a batch needs classes, and a teacher or outsider can do neither", async () => {
    await reset();
    const b = await saveBatch({ name: "Scoped" });
    const s = await student();
    expect(await failure(classesAdmin, `select place_student($1,$2,$3,null)`, [academy, s, sarf])).toMatch(/Not allowed/);
    expect(await failure(studentsAdmin, `select place_student($1,$2,null,$3)`, [academy, s, b])).toMatch(/Not allowed/);
    for (const u of [teacher, otherOwner]) {
      expect(await failure(u, `select place_student($1,$2,$3,null)`, [academy, s, sarf]), String(u)).toMatch(/Not allowed/);
      expect(await failure(u, `select place_student($1,$2,null,$3)`, [academy, s, b]), String(u)).toMatch(/Not allowed/);
    }
    expect(await failure(null, `select place_student($1,$2,$3,null)`, [academy, s, sarf])).toMatch(/permission denied/);
    expect(await failure(studentsAdmin, `select place_student($1,$2,$3,null)`, [academy, s, sarf])).toBeNull();
    expect(await failure(classesAdmin, `select place_student($1,$2,null,$3)`, [academy, s, b])).toBeNull();
  });

  it("writes who placed whom to the audit log", async () => {
    await reset();
    const b = await saveBatch({ name: "Logged" });
    const s = await student();
    await place(owner, s, null, b);
    const log = await su(`select actor_id, details from audit_logs where action='student.placed' and academy_id=$1 order by id desc limit 1`, [academy]);
    expect(log[0].actor_id).toBe(owner);
    expect(log[0].details).toMatchObject({ student: s, course: sarf, batch: b });
  });
});
