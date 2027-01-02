import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 72: one-to-one classes. One call makes the batch, places the student and lays out the weekly classes, or does nothing at all.

let db: Db;
let owner: string, classesAdmin: string, studentsAdmin: string, otherOwner: string, teacher: string, outsider: string;
let academy: string, other: string, sarf: string, nahw: string, otherCourse: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};

let nextStudent = 0;
const student = async (name = `Pupil ${nextStudent++}`, inAcademy = academy) => {
  const id = await newUser(db, name);
  await su(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student','active')`, [inAcademy, id]);
  return id;
};

type Args = { who: string; course?: string; teacherId?: string | null; days?: number[]; at?: string; url?: string | null; minutes?: number; weeks?: number; as?: string | null };
const setup = (a: Args) =>
  q(a.as === undefined ? owner : a.as,
    `select setup_one_to_one(p_academy=>$1,p_student=>$2,p_course=>$3,p_teacher=>$4,p_weekdays=>$5::int[],p_start_time=>$6::time,p_join_url=>$7,p_minutes=>$8,p_weeks=>$9) id`,
    [academy, a.who, a.course ?? sarf, a.teacherId === undefined ? teacher : a.teacherId, a.days ?? [1, 3], a.at ?? "17:00", a.url === undefined ? "https://meet.example.com/abc" : a.url, a.minutes ?? 30, a.weeks ?? 4],
  ).then((r) => r[0].id as string);

const batchOf = async (id: string) => (await su(`select * from academy_batches where id=$1`, [id]))[0];
const sessionCount = async (id: string) => Number((await su(`select count(*)::int n from class_sessions where batch_id=$1`, [id]))[0].n);
const activeBatches = async (who: string) =>
  (await su(`select batch_id from batch_students where student_id=$1 and status='active' order by joined_at`, [who])).map((r) => r.batch_id as string);
const reset = async () => {
  await su(`delete from class_sessions`);
  await su(`delete from batch_students`);
  await su(`delete from academy_batches`);
  await su(`delete from enrollments`);
};

beforeAll(async () => {
  db = await createDb();
  [owner, classesAdmin, studentsAdmin, otherOwner, teacher, outsider] = await Promise.all(
    ["owner", "classesAdmin", "studentsAdmin", "otherOwner", "Ustadh One", "Ustadh Outside"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('One Academy','one-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other One Academy','other-one-academy') r`))[0].r;
  await su(`update academies set status='active'`);
  await su(
    `insert into memberships (academy_id,user_id,role,scopes) values ($1,$2,'academy_admin',array['classes']), ($1,$3,'academy_admin',array['students']), ($1,$4,'instructor',null)`,
    [academy, classesAdmin, studentsAdmin, teacher],
  );
  await su(`insert into memberships (academy_id,user_id,role) values ($1,$2,'instructor')`, [other, outsider]);
  sarf = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'sarf','Sarf Basics',$2) returning id`, [academy, owner]))[0].id;
  nahw = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'nahw','Nahw',$2) returning id`, [academy, owner]))[0].id;
  otherCourse = (await q(otherOwner, `insert into courses (academy_id,slug,title,created_by) values ($1,'fiqh','Fiqh',$2) returning id`, [other, otherOwner]))[0].id;
});

describe("the kind of a batch", () => {
  it("is a group unless made otherwise, and only those two kinds exist", async () => {
    await reset();
    const id = (await q(owner, `select save_batch(p_academy=>$1,p_name=>'Evening group') id`, [academy]))[0].id;
    expect((await batchOf(id)).kind).toBe("group");
    await expect(su(`insert into academy_batches (academy_id,name,kind) values ($1,'Odd kind','private')`, [academy])).rejects.toThrow(/academy_batches_kind_check/);
  });

  it("holds one student and never fills itself: a one-to-one with room for three is refused by the table itself", async () => {
    await expect(su(`insert into academy_batches (academy_id,name,kind,capacity) values ($1,'Bad one',  'one_to_one', 3)`, [academy])).rejects.toThrow(/academy_batches_one_to_one_check/);
    await expect(su(`insert into academy_batches (academy_id,name,kind,capacity,auto_fill,course_id) values ($1,'Bad two','one_to_one',1,true,$2)`, [academy, sarf])).rejects.toThrow(/academy_batches_one_to_one_check/);
  });

  it("cannot be turned from one kind into the other", async () => {
    await reset();
    const s = await student();
    const id = await setup({ who: s });
    await expect(su(`update academy_batches set kind='group' where id=$1`, [id])).rejects.toThrow(/cannot change between/);
  });
});

describe("setting up a one-to-one class", () => {
  it("makes the batch, places the student, enrols them and lays out the weekly classes in one go", async () => {
    await reset();
    const s = await student();
    const id = await setup({ who: s, days: [1, 3], weeks: 4 });
    const b = await batchOf(id);
    expect(b).toMatchObject({ kind: "one_to_one", capacity: 1, auto_fill: false, status: "running", teacher_id: teacher, course_id: sarf, join_url: "https://meet.example.com/abc" });
    expect(b.name).toMatch(/^One-to-one: Pupil \d+ \(Sarf Basics\)$/);
    expect(await activeBatches(s)).toEqual([id]);
    expect(Number((await su(`select count(*)::int n from enrollments where user_id=$1 and course_id=$2 and status='active'`, [s, sarf]))[0].n)).toBe(1);
    expect(await sessionCount(id)).toBe(8);                     // two days a week for four weeks
    const lens = await su(`select distinct extract(epoch from ends_at - starts_at)::int s from class_sessions where batch_id=$1`, [id]);
    expect(lens).toEqual([{ s: 30 * 60 }]);                      // a thirty-minute lesson
    expect((await su(`select count(*)::int n from audit_logs where action='one_to_one.setup' and entity_id=$1`, [id]))[0].n).toBe(1);
  });

  it("can be set up by an admin with the classes scope, and by nobody else", async () => {
    await reset();
    expect(await failure(classesAdmin, `select setup_one_to_one($1,$2,$3,$4,'{1}'::int[],'17:00'::time)`, [academy, await student(), sarf, teacher])).toBeNull();
    for (const [u, who] of [[studentsAdmin, "studentsAdmin"], [teacher, "teacher"], [otherOwner, "otherOwner"]] as const) {
      expect(await failure(u, `select setup_one_to_one($1,$2,$3,$4,'{1}'::int[],'17:00'::time)`, [academy, await student(), sarf, teacher]), who).toMatch(/Not allowed/);
    }
    expect(await failure(null, `select setup_one_to_one($1,$2,$3,$4,'{1}'::int[],'17:00'::time)`, [academy, await student(), sarf, teacher])).toMatch(/permission denied/);
  });

  it("refuses what does not belong together, and keeps nothing when it does", async () => {
    await reset();
    const s = await student();
    const stranger = await student("Pupil elsewhere", other);
    const before = async () => Number((await su(`select count(*)::int n from academy_batches`))[0].n);
    expect(await failure(owner, `select setup_one_to_one($1,$2,$3,$4,'{1}'::int[],'17:00'::time)`, [academy, stranger, sarf, teacher])).toMatch(/active students of this academy/);
    expect(await failure(owner, `select setup_one_to_one($1,$2,$3,$4,'{1}'::int[],'17:00'::time)`, [academy, s, otherCourse, teacher])).toMatch(/course of this academy/);
    expect(await failure(owner, `select setup_one_to_one($1,$2,$3,$4,'{1}'::int[],'17:00'::time)`, [academy, s, sarf, outsider])).toMatch(/teacher from this academy/);
    expect(await failure(owner, `select setup_one_to_one($1,$2,$3,null,'{1}'::int[],'17:00'::time)`, [academy, s, sarf])).toMatch(/teacher from this academy/);
    expect(await failure(owner, `select setup_one_to_one($1,$2,$3,$4,'{1}'::int[],'17:00'::time,'http://meet.example.com/abc')`, [academy, s, sarf, teacher])).toMatch(/https/);
    // This one passes every check above and fails last, while laying out the classes: the batch made before it must not stay.
    expect(await failure(owner, `select setup_one_to_one($1,$2,$3,$4,'{}'::int[],'17:00'::time)`, [academy, s, sarf, teacher])).toMatch(/at least one day/);
    expect(await before()).toBe(0);
    expect(await activeBatches(s)).toEqual([]);
    expect(Number((await su(`select count(*)::int n from enrollments where user_id=$1`, [s]))[0].n)).toBe(0);
  });

  it("does not make a second one-to-one class for the same student and course, but allows another course", async () => {
    await reset();
    const s = await student();
    await setup({ who: s });
    expect(await failure(owner, `select setup_one_to_one($1,$2,$3,$4,'{2}'::int[],'17:00'::time)`, [academy, s, sarf, teacher])).toMatch(/already has a one-to-one/);
    expect(await failure(owner, `select setup_one_to_one($1,$2,$3,$4,'{2}'::int[],'17:00'::time)`, [academy, s, nahw, teacher])).toBeNull();
    expect((await activeBatches(s)).length).toBe(2);
  });

  it("finds a free name when two students share one", async () => {
    await reset();
    const a = await newUser(db, "Same Name"); const b = await newUser(db, "Same Name");
    for (const id of [a, b]) await su(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student','active')`, [academy, id]);
    const one = await batchOf(await setup({ who: a }));
    const two = await batchOf(await setup({ who: b, at: "18:00" }));
    expect(one.name).toBe("One-to-one: Same Name (Sarf Basics)");
    expect(two.name).toBe("One-to-one: Same Name (Sarf Basics) 2");
  });

  it("moves the student out of a group batch of the same course", async () => {
    await reset();
    const s = await student();
    const group = (await q(owner, `select save_batch(p_academy=>$1,p_name=>'Sarf evening',p_course=>$2) id`, [academy, sarf]))[0].id;
    await q(owner, `select place_student($1,$2,$3,$4)`, [academy, s, sarf, group]);
    const one = await setup({ who: s });
    expect(await activeBatches(s)).toEqual([one]);
  });
});

describe("how a one-to-one class sits beside groups", () => {
  it("is never chosen by the rule that fills batches, and takes no second student", async () => {
    await reset();
    const auto = (await q(owner, `select save_batch(p_academy=>$1,p_name=>'Sarf auto',p_course=>$2,p_auto_fill=>true) id`, [academy, sarf]))[0].id;
    const a = await student();
    const one = await setup({ who: a });
    const b = await student();
    await q(owner, `select place_student($1,$2,$3,null)`, [academy, b, sarf]);   // enrols, so the rule picks a batch
    expect(await activeBatches(b)).toEqual([auto]);
    expect(await activeBatches(a)).toEqual([one]);
    expect(await failure(owner, `select place_student($1,$2,$3,$4)`, [academy, b, sarf, one])).toMatch(/full/);
  });

  it("keeps its limit of one and its switch off when it is edited", async () => {
    await reset();
    const one = await setup({ who: await student() });
    await q(owner, `select save_batch(p_academy=>$1,p_id=>$2,p_name=>'Renamed one-to-one',p_course=>$3,p_teacher=>$4,p_capacity=>5,p_status=>'running',p_auto_fill=>true)`, [academy, one, sarf, teacher]);
    const b = await batchOf(one);
    expect(b).toMatchObject({ name: "Renamed one-to-one", capacity: 1, auto_fill: false, kind: "one_to_one" });
  });
});

describe("students waiting for a class", () => {
  it("lists enrolled students with no batch for the course, and drops them once they are placed", async () => {
    await reset();
    const waiting = await student("Waiting Pupil");
    const placed = await student("Placed Pupil");
    const grouped = await student("Grouped Pupil");
    await q(owner, `select place_student($1,$2,$3,null)`, [academy, waiting, sarf]);
    await q(owner, `select place_student($1,$2,$3,null)`, [academy, placed, sarf]);
    await setup({ who: placed });
    const group = (await q(owner, `select save_batch(p_academy=>$1,p_name=>'Nahw group',p_course=>$2) id`, [academy, nahw]))[0].id;
    await q(owner, `select place_student($1,$2,$3,$4)`, [academy, grouped, nahw, group]);
    const rows = await q(owner, `select * from waiting_for_class($1)`, [academy]);
    expect(rows.map((r) => r.full_name)).toEqual(["Waiting Pupil"]);
    expect(rows[0]).toMatchObject({ student_id: waiting, course_id: sarf, course_title: "Sarf Basics" });
    await setup({ who: waiting, at: "18:00" });
    expect(await q(owner, `select * from waiting_for_class($1)`, [academy])).toEqual([]);
  });

  it("is for the people who place students, and nobody else", async () => {
    for (const u of [owner, classesAdmin, studentsAdmin]) expect(await failure(u, `select * from waiting_for_class($1)`, [academy]), String(u)).toBeNull();
    for (const u of [teacher, otherOwner]) expect(await failure(u, `select * from waiting_for_class($1)`, [academy]), String(u)).toMatch(/Not allowed/);
    expect(await failure(null, `select * from waiting_for_class($1)`, [academy])).toMatch(/permission denied/);
  });
});

describe("what the student reads", () => {
  it("shows the student their one-to-one class with its kind and teacher", async () => {
    await reset();
    const s = await student();
    const group = (await q(owner, `select save_batch(p_academy=>$1,p_name=>'Nahw group',p_course=>$2,p_teacher=>$3) id`, [academy, nahw, teacher]))[0].id;
    await q(owner, `select place_student($1,$2,$3,$4)`, [academy, s, nahw, group]);
    const one = await setup({ who: s });
    const mine = await q(s, `select * from my_batches($1)`, [academy]);
    const byId = new Map(mine.map((r) => [r.batch_id, r]));
    expect(byId.get(one)).toMatchObject({ batch_kind: "one_to_one", teacher_name: "Ustadh One", course_title: "Sarf Basics" });
    expect(byId.get(group)).toMatchObject({ batch_kind: "group" });
    expect(byId.get(one)!.next_class).not.toBeNull();
  });
});
