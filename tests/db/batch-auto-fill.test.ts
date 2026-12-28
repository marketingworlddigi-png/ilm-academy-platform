import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 50: a batch can fill itself. Every way of enrolling goes through enroll_user, so one rule covers them all.

let db: Db;
let owner: string, helper: string, otherOwner: string, teacher: string;
let academy: string, other: string, sarf: string, nahw: string, otherCourse: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};

const saveBatch = (user: string | null, args: Record<string, unknown> = {}) => {
  const a = { academy, id: null, name: "Batch", course: sarf, capacity: null, status: "open", auto: false, ...args };
  return q(user, `select save_batch(p_academy=>$1,p_id=>$2,p_name=>$3,p_course=>$4,p_capacity=>$5,p_status=>$6,p_auto_fill=>$7) id`,
    [a.academy, a.id, a.name, a.course, a.capacity, a.status, a.auto]).then((r) => r[0].id as string);
};

let nextStudent = 0;
const student = async () => newUser(db, `auto${nextStudent++}`);
/** The server-side step every enrolment goes through. Clients cannot call it, so it runs as the database owner. */
const enroll = async (course: string, user: string) => (await su(`select enroll_user($1,$2) id`, [course, user]))[0].id as string;
const batchOf = async (user: string, course = sarf): Promise<string | null> =>
  (await su(
    `select bs.batch_id from batch_students bs join academy_batches b on b.id = bs.batch_id where bs.student_id=$1 and b.course_id=$2 and bs.status='active'`,
    [user, course],
  ))[0]?.batch_id ?? null;
const roster = async (batch: string) => Number((await su(`select count(*)::int n from batch_students where batch_id=$1 and status='active'`, [batch]))[0].n);
const emailOf = async (user: string) => (await su(`select email from auth.users where id=$1`, [user]))[0].email as string;
const resetBatches = async () => {
  await su(`delete from batch_students`);
  await su(`delete from academy_batches`);
};

beforeAll(async () => {
  db = await createDb();
  [owner, helper, otherOwner, teacher] = await Promise.all(["owner", "helper", "otherOwner", "teacher"].map((n) => newUser(db, n)));
  academy = (await q(owner, `select register_academy('Auto Academy','auto-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Auto Academy','other-auto-academy') r`))[0].r;
  await su(`update academies set status='active'`);
  await su(`insert into memberships (academy_id,user_id,role,scopes) values ($1,$2,'academy_admin',array['classes']), ($1,$3,'instructor',null)`, [academy, helper, teacher]);
  sarf = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'sarf','Sarf Basics',$2) returning id`, [academy, owner]))[0].id;
  nahw = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'nahw','Nahw',$2) returning id`, [academy, owner]))[0].id;
  otherCourse = (await q(otherOwner, `insert into courses (academy_id,slug,title,created_by) values ($1,'fiqh','Fiqh',$2) returning id`, [other, otherOwner]))[0].id;
});

describe("saving the switch", () => {
  it("stays off unless asked for, and survives the old way of calling save_batch", async () => {
    const plain = await q(owner, `select save_batch(p_academy=>$1,p_name=>'Plain') id`, [academy]);
    expect((await su(`select auto_fill from academy_batches where id=$1`, [plain[0].id]))[0].auto_fill).toBe(false);
    const withCourse = await saveBatch(owner, { name: "Switch off", course: sarf });
    expect((await su(`select auto_fill from academy_batches where id=$1`, [withCourse]))[0].auto_fill).toBe(false);
  });

  it("can be turned on and off, and the change is written to the audit log", async () => {
    const id = await saveBatch(owner, { name: "Evening", auto: true });
    expect((await su(`select auto_fill from academy_batches where id=$1`, [id]))[0].auto_fill).toBe(true);
    await saveBatch(owner, { id, name: "Evening", auto: false });
    expect((await su(`select auto_fill from academy_batches where id=$1`, [id]))[0].auto_fill).toBe(false);
    const logs = await su(`select details from audit_logs where entity_id=$1 order by created_at, id`, [id]);
    expect(logs.map((l) => l.details.auto_fill)).toEqual([true, false]);
  });

  it("needs a course, because a batch fills itself with students of one course only", async () => {
    expect(await failure(owner, `select save_batch(p_academy=>$1,p_name=>'No course',p_auto_fill=>true)`, [academy])).toMatch(/Choose a course first/);
  });

  it("is switched off for a finished or archived batch", async () => {
    const id = await saveBatch(owner, { name: "Will finish", auto: true });
    await saveBatch(owner, { id, name: "Will finish", auto: true, status: "finished" });
    expect((await su(`select auto_fill, status from academy_batches where id=$1`, [id]))[0]).toEqual({ auto_fill: false, status: "finished" });
    const second = await saveBatch(owner, { name: "Will archive", auto: true, status: "archived" });
    expect((await su(`select auto_fill from academy_batches where id=$1`, [second]))[0].auto_fill).toBe(false);
  });

  it("is for people who run classes: a teacher, an outsider and a visitor cannot use it", async () => {
    for (const u of [teacher, otherOwner]) {
      expect(await failure(u, `select save_batch(p_academy=>$1,p_name=>'Sneaky',p_course=>$2,p_auto_fill=>true)`, [academy, sarf]), String(u)).toMatch(/Not allowed/);
    }
    expect(await failure(null, `select save_batch(p_academy=>$1,p_name=>'Sneaky',p_course=>$2,p_auto_fill=>true)`, [academy, sarf])).toMatch(/permission denied/);
    expect(await failure(helper, `select save_batch(p_academy=>$1,p_name=>'Helper auto',p_course=>$2,p_auto_fill=>true)`, [academy, sarf])).toBeNull();
  });

  it("keeps a single save_batch function, so a call cannot be ambiguous", async () => {
    expect((await su(`select count(*)::int n from pg_proc where proname='save_batch'`))[0].n).toBe(1);
  });

  it("clients cannot call the rule or the enrolment step themselves", async () => {
    const student0 = await student();
    expect(await failure(owner, `select auto_assign_batch($1,$2)`, [sarf, student0])).toMatch(/permission denied/);
    expect(await failure(owner, `select enroll_user($1,$2)`, [sarf, student0])).toMatch(/permission denied/);
    expect(await failure(null, `select auto_assign_batch($1,$2)`, [sarf, student0])).toMatch(/permission denied/);
  });
});

describe("filling automatically", () => {
  it("puts a new student into the automatic batch of the course", async () => {
    await resetBatches();
    const b = await saveBatch(owner, { name: "Morning", auto: true });
    const s = await student();
    await enroll(sarf, s);
    expect(await batchOf(s)).toBe(b);
  });

  it("leaves a student alone when no batch is automatic, and still enrols them", async () => {
    await resetBatches();
    await saveBatch(owner, { name: "By hand only", auto: false });
    const s = await student();
    const id = await enroll(sarf, s);
    expect(typeof id).toBe("string");
    expect(await batchOf(s)).toBeNull();
    expect((await su(`select status from enrollments where id=$1`, [id]))[0].status).toBe("active");
  });

  it("fills the oldest batch first and moves to the next one when it is full", async () => {
    await resetBatches();
    const first = await saveBatch(owner, { name: "First", auto: true, capacity: 2 });
    const second = await saveBatch(owner, { name: "Second", auto: true, capacity: 2 });
    const people = await Promise.all([student(), student(), student(), student()]);
    for (const p of people) await enroll(sarf, p);
    expect(await Promise.all(people.map((p) => batchOf(p)))).toEqual([first, first, second, second]);
    expect(await roster(first)).toBe(2);
    expect(await roster(second)).toBe(2);
  });

  it("enrols the student even when every automatic batch is full", async () => {
    const extra = await student();
    const id = await enroll(sarf, extra);
    expect(typeof id).toBe("string");
    expect(await batchOf(extra)).toBeNull();
    expect((await su(`select 1 from enrollments where user_id=$1 and course_id=$2 and status='active'`, [extra, sarf]))).toHaveLength(1);
  });

  it("takes everyone when the batch has no limit", async () => {
    await resetBatches();
    const b = await saveBatch(owner, { name: "Unlimited", auto: true, capacity: null });
    for (let i = 0; i < 6; i++) await enroll(sarf, await student());
    expect(await roster(b)).toBe(6);
  });

  it("once a place is freed the next new student takes it", async () => {
    await resetBatches();
    const b = await saveBatch(owner, { name: "One seat", auto: true, capacity: 1 });
    const a = await student();
    await enroll(sarf, a);
    const c = await student();
    await enroll(sarf, c);
    expect(await batchOf(c)).toBeNull();
    await q(owner, `select remove_batch_student($1,$2)`, [b, a]);
    const d = await student();
    await enroll(sarf, d);
    expect(await batchOf(d)).toBe(b);
  });

  it("skips a batch that is not open or running, and one that is not automatic", async () => {
    await resetBatches();
    const finished = await saveBatch(owner, { name: "Done", auto: true });
    await saveBatch(owner, { id: finished, name: "Done", status: "finished", auto: true });
    await saveBatch(owner, { name: "Manual", auto: false });
    const running = await saveBatch(owner, { name: "Running", auto: true, status: "running" });
    const s = await student();
    await enroll(sarf, s);
    expect(await batchOf(s)).toBe(running);
  });

  it("only looks at batches of the same course", async () => {
    await resetBatches();
    const sarfBatch = await saveBatch(owner, { name: "Sarf auto", auto: true, course: sarf });
    const nahwBatch = await saveBatch(owner, { name: "Nahw auto", auto: true, course: nahw });
    const s = await student();
    await enroll(nahw, s);
    expect(await batchOf(s, nahw)).toBe(nahwBatch);
    expect(await batchOf(s, sarf)).toBeNull();
    expect(await roster(sarfBatch)).toBe(0);
  });

  it("does not touch another academy", async () => {
    await resetBatches();
    const mine = await saveBatch(owner, { name: "Mine", auto: true });
    const theirs = await q(otherOwner, `select save_batch(p_academy=>$1,p_name=>'Theirs',p_course=>$2,p_auto_fill=>true) id`, [other, otherCourse]).then((r) => r[0].id as string);
    const s = await student();
    await enroll(otherCourse, s);
    expect(await roster(theirs)).toBe(1);
    expect(await roster(mine)).toBe(0);
  });

  it("does not put a student in a second batch of the same course", async () => {
    await resetBatches();
    const first = await saveBatch(owner, { name: "Hand picked", auto: false });
    const auto = await saveBatch(owner, { name: "Automatic", auto: true });
    const s = await student();
    await enroll(sarf, s);
    expect(await batchOf(s)).toBe(auto);
    await q(owner, `select add_batch_students($1, array[$2]::uuid[])`, [first, s]);
    // enrolling again changes nothing: the seat is already active
    await enroll(sarf, s);
    expect(await roster(auto)).toBe(1);
    expect(await roster(first)).toBe(1);
  });

  it("does not move students who were already enrolled before the batch was made automatic", async () => {
    await resetBatches();
    const before = await student();
    await enroll(sarf, before);
    const b = await saveBatch(owner, { name: "Late auto", auto: true });
    expect(await roster(b)).toBe(0);
    expect(await batchOf(before)).toBeNull();
  });

  it("puts a returning student back when they enrol again after withdrawing", async () => {
    await resetBatches();
    const b = await saveBatch(owner, { name: "Return", auto: true });
    const s = await student();
    await enroll(sarf, s);
    expect(await batchOf(s)).toBe(b);
    await su(`update enrollments set status='withdrawn' where user_id=$1 and course_id=$2`, [s, sarf]);
    await su(`update batch_students set status='left', left_at=now() where student_id=$1`, [s]);
    expect(await batchOf(s)).toBeNull();
    await enroll(sarf, s);
    expect(await batchOf(s)).toBe(b);
    expect((await su(`select status from enrollments where user_id=$1 and course_id=$2`, [s, sarf]))[0].status).toBe("active");
  });

  it("refuses a suspended student exactly as before", async () => {
    await resetBatches();
    await saveBatch(owner, { name: "Suspended test", auto: true });
    const s = await student();
    await su(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student','suspended')`, [academy, s]);
    await expect(enroll(sarf, s)).rejects.toThrow(/You cannot enroll/);
  });

  it("leaves an unknown course as the same plain error", async () => {
    await expect(enroll("00000000-0000-0000-0000-000000000000", await student())).rejects.toThrow(/Course not found/);
  });
});

describe("adding students by hand", () => {
  it("the Add a student and Import forms: with no batch chosen, the automatic one is used", async () => {
    await resetBatches();
    const b = await saveBatch(owner, { name: "Auto for imports", auto: true });
    const s = await student();
    const r = (await q(owner, `select import_students($1,$2::jsonb,$3,null) r`, [academy, JSON.stringify([{ name: "Imported One", email: await emailOf(s) }]), sarf]))[0].r;
    expect(r.joined).toBe(1);
    expect(await batchOf(s)).toBe(b);
  });

  it("a batch chosen by hand wins, and the student is not also put in the automatic one", async () => {
    await resetBatches();
    const auto = await saveBatch(owner, { name: "Automatic", auto: true });
    const chosen = await saveBatch(owner, { name: "Chosen", auto: false });
    const s = await student();
    const r = (await q(owner, `select import_students($1,$2::jsonb,$3,$4) r`, [academy, JSON.stringify([{ name: "Imported Two", email: await emailOf(s) }]), sarf, chosen]))[0].r;
    expect(r.joined).toBe(1);
    expect(await batchOf(s)).toBe(chosen);
    expect(await roster(auto)).toBe(0);
    expect(await roster(chosen)).toBe(1);
  });

  it("the by-hand switch does not leak into the next student", async () => {
    await resetBatches();
    const auto = await saveBatch(owner, { name: "Automatic", auto: true });
    const chosen = await saveBatch(owner, { name: "Chosen", auto: false });
    const a = await student();
    const b = await student();
    await q(owner, `select import_students($1,$2::jsonb,$3,$4) r`, [academy, JSON.stringify([{ name: "Hand One", email: await emailOf(a) }]), sarf, chosen]);
    await enroll(sarf, b);
    expect(await batchOf(a)).toBe(chosen);
    expect(await batchOf(b)).toBe(auto);
  });

  it("a chosen batch that is full still says so", async () => {
    await resetBatches();
    const tiny = await saveBatch(owner, { name: "Tiny", auto: false, capacity: 1 });
    const a = await student();
    const b = await student();
    await q(owner, `select import_students($1,$2::jsonb,$3,$4) r`, [academy, JSON.stringify([{ name: "Fits", email: await emailOf(a) }]), sarf, tiny]);
    const r = (await q(owner, `select import_students($1,$2::jsonb,$3,$4) r`, [academy, JSON.stringify([{ name: "Too many", email: await emailOf(b) }]), sarf, tiny]))[0].r;
    expect(r.joined).toBe(0);
    expect(r.problems[0].reason).toMatch(/full/i);
  });
});
