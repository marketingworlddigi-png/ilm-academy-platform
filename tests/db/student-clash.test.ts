import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 74: one student, one class at a time. Whatever the screen, the database refuses to put a student in two classes that overlap,
// names the students and the class they clash with, and leaves the timetable and the rosters as they were. Cancelled classes, archived
// batches and batches a student has left do not count, and neither does another academy's timetable.

let db: Db;
let owner: string, classesAdmin: string, studentsAdmin: string, otherOwner: string, teacherA: string, outsider: string;
let academy: string, other: string, sarf: string, nahw: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const sqlstate = async (sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await su(sql, params); return null; } catch (e) { return (e as { code?: string }).code ?? "no-code"; }
};

// A Tuesday in 2030, in Pakistan time (+05): every test uses fixed times so a clash is a matter of arithmetic, not of the clock.
const at = (hhmm: string, day = "2030-03-05") => `${day} ${hhmm}+05`;

let nextStudent = 0;
const student = async (name = `Pupil ${nextStudent++}`, inAcademy = academy) => {
  const id = await newUser(db, name);
  await su(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student','active')`, [inAcademy, id]);
  return id;
};
const batch = async (name: string, course: string | null = null, extra = "") =>
  (await q(owner, `select save_batch(p_academy=>$1,p_name=>$2,p_course=>$3${extra}) id`, [academy, name, course]))[0].id as string;
const session = (user: string | null, b: string, start: string, minutes = 30) =>
  q(user, `select save_session(p_batch=>$1,p_title=>'Class',p_starts_at=>$2::timestamptz,p_minutes=>$3) id`, [b, start, minutes]).then((r) => r[0].id as string);
const weekly = (user: string | null, b: string, days: number[], time: string, weeks = 2, from = "2030-03-04") =>
  q(user, `select schedule_sessions(p_batch=>$1,p_title=>'Weekly',p_weekdays=>$2::int[],p_start_time=>$3::time,p_minutes=>30,p_from=>$4::date,p_weeks=>$5) n`, [b, days, time, from, weeks]).then((r) => Number(r[0].n));
/** A direct insert: it goes through the same trigger as every other way of joining a batch. */
const put = (b: string, s: string, inAcademy = academy) =>
  su(`insert into batch_students (batch_id,student_id,academy_id) values ($1,$2,$3)`, [b, s, inAcademy]);
const add = (user: string | null, b: string, who: string[]) => q(user, `select add_batch_students($1,$2::uuid[]) n`, [b, who]);
const count = async (b: string) => Number((await su(`select count(*)::int n from class_sessions where batch_id=$1`, [b]))[0].n);
const members = async (b: string) =>
  (await su(`select student_id from batch_students where batch_id=$1 and status='active' order by student_id`, [b])).map((r) => r.student_id as string).sort();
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
  [owner, classesAdmin, studentsAdmin, otherOwner, teacherA, outsider] = await Promise.all(
    ["owner", "classesAdmin", "studentsAdmin", "otherOwner", "Ustadh Alpha", "Ustadh Outside"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Student Clash Academy','student-clash-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Student Academy','other-student-academy') r`))[0].r;
  await su(`update academies set status='active'`);
  await su(
    `insert into memberships (academy_id,user_id,role,scopes) values ($1,$2,'academy_admin',array['classes']), ($1,$3,'academy_admin',array['students']), ($1,$4,'instructor',null)`,
    [academy, classesAdmin, studentsAdmin, teacherA],
  );
  await su(`insert into memberships (academy_id,user_id,role) values ($1,$2,'instructor')`, [other, outsider]);
  sarf = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'sarf','Sarf Basics',$2) returning id`, [academy, owner]))[0].id;
  nahw = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'nahw','Nahw',$2) returning id`, [academy, owner]))[0].id;
});

describe("one class at a time, when students are added to a batch", () => {
  it("refuses a student who is in another class at that time, and names the student and the other class", async () => {
    await reset();
    const aisha = await student("Aisha");
    const a = await batch("Evening A"), b = await batch("Morning B");
    await put(a, aisha);
    await session(owner, a, at("17:00"));
    await session(owner, b, at("17:00"));
    const msg = await failure(owner, `select add_batch_students($1,$2::uuid[])`, [b, [aisha]]);
    expect(msg).toMatch(/Aisha cannot join "Morning B": its class on Tuesday 5 March from 5:00 pm to 5:30 pm is at the same time as "Evening A"\./);
    expect(msg).toMatch(/A student cannot be in two classes at the same time\./);
    expect(await members(b)).toEqual([]);
  });

  it("adds nobody when any one of them clashes, and leaves the free students out too", async () => {
    await reset();
    const busy = await student("Bilal"), free = await student("Chand");
    const a = await batch("Evening A"), b = await batch("Morning B");
    await put(a, busy);
    await session(owner, a, at("17:00"));
    await session(owner, b, at("17:10"));
    const msg = await failure(owner, `select add_batch_students($1,$2::uuid[])`, [b, [busy, free]]);
    expect(msg).toMatch(/Bilal cannot join "Morning B"/);
    expect(msg).not.toMatch(/Chand/);
    expect(await members(b)).toEqual([]);
  });

  it("names two students, and the first two and a count when there are more", async () => {
    await reset();
    const [d1, d2, d3, d4] = [await student("Aisha"), await student("Bilal"), await student("Chand"), await student("Dawood")];
    const a = await batch("Evening A"), b = await batch("Morning B");
    for (const s of [d1, d2, d3, d4]) await put(a, s);
    await session(owner, a, at("17:00"));
    await session(owner, b, at("17:00"));
    expect(await failure(owner, `select add_batch_students($1,$2::uuid[])`, [b, [d2, d1]])).toMatch(/Aisha and Bilal cannot join "Morning B"/);
    expect(await failure(owner, `select add_batch_students($1,$2::uuid[])`, [b, [d1, d2, d3]])).toMatch(/Aisha, Bilal and Chand cannot join "Morning B"/);
    expect(await failure(owner, `select add_batch_students($1,$2::uuid[])`, [b, [d1, d2, d3, d4]])).toMatch(/Aisha, Bilal and 2 more students cannot join "Morning B"/);
  });

  it("allows a batch whose classes only touch the student's other classes, or sit on another day", async () => {
    await reset();
    const s = await student();
    const a = await batch("First"), b = await batch("Touching"), c = await batch("Other day");
    await put(a, s);
    await session(owner, a, at("17:00"), 30);
    await session(owner, b, at("17:30"), 30);
    await session(owner, b, at("16:30"), 30);
    await session(owner, c, at("17:00", "2030-03-06"), 30);
    await expect(add(owner, b, [s])).resolves.toBeTruthy();
    await expect(add(owner, c, [s])).resolves.toBeTruthy();
    expect(await activeBatches(s)).toHaveLength(3);
  });

  it("does not count cancelled classes, archived batches, batches the student has left, or classes that are over", async () => {
    await reset();
    const s = await student();
    const target = await batch("Target");
    await session(owner, target, at("17:00"));

    const cancelled = await batch("Cancelled one");
    await put(cancelled, s);
    const c1 = await session(owner, cancelled, at("17:00"));
    await su(`update class_sessions set status='cancelled' where id=$1`, [c1]);

    const archived = await batch("Archived one");
    await put(archived, s);
    await session(owner, archived, at("17:00"));
    await su(`update academy_batches set status='archived' where id=$1`, [archived]);

    const left = await batch("Left one");
    await put(left, s);
    await session(owner, left, at("17:00"));
    await su(`update batch_students set status='left', left_at=now() where batch_id=$1 and student_id=$2`, [left, s]);

    await expect(add(owner, target, [s])).resolves.toBeTruthy();
    expect(await members(target)).toEqual([s]);
  });

  it("does not look at another academy's timetable", async () => {
    await reset();
    const s = await student("Aisha");
    await su(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student','active')`, [other, s]);
    const theirs = (await q(otherOwner, `select save_batch(p_academy=>$1,p_name=>'Their evening') id`, [other]))[0].id as string;
    await put(theirs, s, other);
    await q(otherOwner, `select save_session(p_batch=>$1,p_title=>'Class',p_starts_at=>$2::timestamptz,p_minutes=>30)`, [theirs, at("17:00")]);
    const mine = await batch("My evening");
    await session(owner, mine, at("17:00"));
    const msg = await failure(owner, `select add_batch_students($1,$2::uuid[])`, [mine, [s]]);
    expect(msg).toBeNull();
    expect(await members(mine)).toEqual([s]);
  });

  it("does not check a student who is already in the batch again", async () => {
    await reset();
    const s = await student();
    const a = await batch("Old one"), b = await batch("Old two");
    await put(a, s);
    await put(b, s);
    await su(`alter table class_sessions disable trigger class_sessions_one_student`);
    try {
      await su(`insert into class_sessions (academy_id,batch_id,title,starts_at,ends_at) values ($1,$2,'Old',$4::timestamptz,$4::timestamptz + interval '30 minutes'), ($1,$3,'Old',$4::timestamptz,$4::timestamptz + interval '30 minutes')`, [academy, a, b, at("17:00")]);
    } finally {
      await su(`alter table class_sessions enable trigger class_sessions_one_student`);
    }
    expect(Number((await add(owner, b, [s]))[0].n)).toBe(0);
  });

  it("guards a direct insert and a student coming back into a batch they had left", async () => {
    await reset();
    const s = await student("Aisha");
    const a = await batch("Evening A"), b = await batch("Morning B");
    await put(a, s);
    await session(owner, a, at("17:00"));
    await session(owner, b, at("17:00"));
    await expect(put(b, s)).rejects.toThrow(/Aisha cannot join "Morning B"/);
    // Out of the way, then back in: the return is a join like any other.
    await su(`insert into batch_students (batch_id,student_id,academy_id,status,left_at) values ($1,$2,$3,'left',now())`, [b, s, academy]);
    await expect(su(`update batch_students set status='active', left_at=null where batch_id=$1 and student_id=$2`, [b, s])).rejects.toThrow(/Aisha cannot join "Morning B"/);
    expect(await members(b)).toEqual([]);
  });
});

describe("one class at a time, when a class is put on a batch that has students", () => {
  it("refuses a class that lands on a student's other class, and names the student and that class", async () => {
    await reset();
    const aisha = await student("Aisha");
    const a = await batch("Evening A"), b = await batch("Morning B");
    await put(a, aisha);
    await put(b, aisha);
    await session(owner, a, at("17:00"));
    const msg = await failure(owner, `select save_session(p_batch=>$1,p_title=>'Class',p_starts_at=>$2::timestamptz,p_minutes=>30)`, [b, at("17:20")]);
    expect(msg).toMatch(/Aisha is already in "Evening A" on Tuesday 5 March from 5:00 pm to 5:30 pm\. A student cannot be in two classes at the same time\./);
    expect(await count(b)).toBe(0);
  });

  it("uses 'are' for more than one student, and allows touching classes and another day", async () => {
    await reset();
    const [s1, s2] = [await student("Aisha"), await student("Bilal")];
    const a = await batch("Evening A"), b = await batch("Morning B");
    for (const s of [s1, s2]) { await put(a, s); await put(b, s); }
    await session(owner, a, at("17:00"));
    expect(await failure(owner, `select save_session(p_batch=>$1,p_title=>'Class',p_starts_at=>$2::timestamptz,p_minutes=>30)`, [b, at("17:00")])).toMatch(/Aisha and Bilal are already in "Evening A"/);
    await expect(session(owner, b, at("17:30"))).resolves.toBeTruthy();
    await expect(session(owner, b, at("17:00", "2030-03-06"))).resolves.toBeTruthy();
  });

  it("does not mind a batch with no students, or the same student in the same batch", async () => {
    await reset();
    const s = await student();
    const a = await batch("Evening A"), empty = await batch("Empty batch");
    await put(a, s);
    await session(owner, a, at("17:00"));
    await expect(session(owner, empty, at("17:00"))).resolves.toBeTruthy();
    await expect(session(owner, a, at("18:00"))).resolves.toBeTruthy();
  });

  it("frees the hour when a class is cancelled, and refuses to bring it back into a clash", async () => {
    await reset();
    const s = await student();
    const a = await batch("Evening A"), b = await batch("Morning B");
    await put(a, s);
    await put(b, s);
    const first = await session(owner, a, at("17:00"));
    await q(owner, `select save_session(p_batch=>$1,p_id=>$2,p_title=>'Class',p_starts_at=>$3::timestamptz,p_minutes=>30,p_status=>'cancelled')`, [a, first, at("17:00")]);
    await expect(session(owner, b, at("17:00"))).resolves.toBeTruthy();
    const msg = await failure(owner, `select save_session(p_batch=>$1,p_id=>$2,p_title=>'Class',p_starts_at=>$3::timestamptz,p_minutes=>30,p_status=>'scheduled')`, [a, first, at("17:00")]);
    expect(msg).toMatch(/already in "Morning B"/);
  });

  it("refuses moving a class onto another of the student's classes, but lets it keep its own place", async () => {
    await reset();
    const s = await student();
    const a = await batch("Evening A"), b = await batch("Morning B");
    await put(a, s);
    await put(b, s);
    await session(owner, a, at("17:00"));
    const mine = await session(owner, b, at("18:00"));
    expect(await failure(owner, `select save_session(p_batch=>$1,p_id=>$2,p_title=>'Class',p_starts_at=>$3::timestamptz,p_minutes=>30)`, [b, mine, at("17:10")])).toMatch(/already in "Evening A"/);
    await expect(q(owner, `select save_session(p_batch=>$1,p_id=>$2,p_title=>'Renamed',p_starts_at=>$3::timestamptz,p_minutes=>30)`, [b, mine, at("18:00")])).resolves.toBeTruthy();
  });

  it("refuses a whole weekly timetable when any class would clash, and adds none of it", async () => {
    await reset();
    const s = await student("Aisha");
    const a = await batch("Taken"), b = await batch("Wants in");
    await put(a, s);
    await put(b, s);
    await session(owner, a, at("17:00", "2030-03-11"));      // Monday 11 March
    await session(owner, a, at("17:00", "2030-03-13"));      // Wednesday 13 March
    const msg = await failure(owner, `select schedule_sessions(p_batch=>$1,p_title=>'Weekly',p_weekdays=>'{1,3}'::int[],p_start_time=>'17:00'::time,p_minutes=>30,p_from=>'2030-03-04'::date,p_weeks=>2)`, [b]);
    expect(msg).toMatch(/Aisha is already in "Taken" on Monday 11 March from 5:00 pm to 5:30 pm/);
    expect(msg).toMatch(/1 more classes? in this timetable clash as well\. Nothing was added\./);
    expect(await count(b)).toBe(0);
    expect(await weekly(owner, b, [2, 4], "17:00", 2)).toBe(4);
  });

  it("can still mark a class held, which is not a move", async () => {
    await reset();
    const s = await student();
    const a = await batch("Evening A"), b = await batch("Morning B");
    await put(a, s);
    await put(b, s);
    await su(`alter table class_sessions disable trigger class_sessions_one_student`);
    try {
      await su(`insert into class_sessions (academy_id,batch_id,title,starts_at,ends_at) values ($1,$2,'Old',$4::timestamptz,$4::timestamptz + interval '30 minutes'), ($1,$3,'Old',$4::timestamptz,$4::timestamptz + interval '30 minutes')`, [academy, a, b, at("17:00")]);
    } finally {
      await su(`alter table class_sessions enable trigger class_sessions_one_student`);
    }
    await expect(su(`update class_sessions set status='held' where starts_at = $1::timestamptz`, [at("17:00")])).resolves.toBeTruthy();
    await expect(su(`update class_sessions set reminder_sent_at = now()`)).resolves.toBeTruthy();
  });
});

describe("one class at a time, when a student is placed or given a one-to-one class", () => {
  it("moves a student between batches of the same course even at the same hour, because the old place is left first", async () => {
    await reset();
    const s = await student();
    const a = await batch("Sarf A", sarf), b = await batch("Sarf B", sarf);
    await session(owner, a, at("17:00"));
    await session(owner, b, at("17:00"));
    await q(owner, `select place_student($1,$2,$3,$4)`, [academy, s, sarf, a]);
    expect(await activeBatches(s)).toEqual([a]);
    await q(owner, `select place_student($1,$2,$3,$4)`, [academy, s, sarf, b]);
    expect(await activeBatches(s)).toEqual([b]);
  });

  it("refuses a batch of another course that meets when the student is already in a class, and changes nothing", async () => {
    await reset();
    const aisha = await student("Aisha");
    const a = await batch("Sarf A", sarf), b = await batch("Nahw B", nahw);
    await session(owner, a, at("17:00"));
    await session(owner, b, at("17:00"));
    await q(owner, `select place_student($1,$2,$3,$4)`, [academy, aisha, sarf, a]);
    const msg = await failure(owner, `select place_student($1,$2,$3,$4)`, [academy, aisha, nahw, b]);
    expect(msg).toMatch(/Aisha cannot join "Nahw B"/);
    expect(await activeBatches(aisha)).toEqual([a]);
  });

  it("sets up nothing at all when a one-to-one class meets while the student is in a group class", async () => {
    await reset();
    const aisha = await student("Aisha");
    const group = await batch("Group A");
    await put(group, aisha);
    await session(owner, group, at("17:00"));
    const call = (time: string) => failure(owner,
      `select setup_one_to_one(p_academy=>$1,p_student=>$2,p_course=>$3,p_teacher=>$4,p_weekdays=>'{2}'::int[],p_start_time=>$5::time,p_join_url=>'https://meet.example.com/abc',p_minutes=>30,p_from=>'2030-03-04'::date,p_weeks=>1)`,
      [academy, aisha, sarf, teacherA, time]);
    expect(await call("17:00")).toMatch(/Aisha is already in "Group A" on Tuesday 5 March/);
    expect(Number((await su(`select count(*)::int n from academy_batches where kind='one_to_one'`))[0].n)).toBe(0);
    expect(await activeBatches(aisha)).toEqual([group]);
    // An hour later is free, and goes through.
    expect(await call("18:00")).toBeNull();
    expect(Number((await su(`select count(*)::int n from academy_batches where kind='one_to_one'`))[0].n)).toBe(1);
  });
});

describe("one class at a time, when a batch fills itself or students are imported", () => {
  it("skips an open batch that meets when the student is busy, and tries the next one", async () => {
    await reset();
    const busy = await student("Aisha"), free = await student("Bilal");
    const y = await batch("Nahw evening");
    await put(y, busy);
    await session(owner, y, at("17:00"));
    const x1 = await batch("Sarf 5 pm", sarf, ",p_auto_fill=>true"), x2 = await batch("Sarf 6 pm", sarf, ",p_auto_fill=>true");
    await su(`update academy_batches set created_at = now() - interval '2 days' where id=$1`, [x1]);
    await su(`update academy_batches set created_at = now() - interval '1 day' where id=$1`, [x2]);
    await session(owner, x1, at("17:00"));
    await session(owner, x2, at("18:00"));
    await su(`select enroll_user($1,$2)`, [sarf, busy]);
    await su(`select enroll_user($1,$2)`, [sarf, free]);
    expect(await activeBatches(busy)).toEqual([y, x2]);
    expect(await activeBatches(free)).toEqual([x1]);
    expect(Number((await su(`select count(*)::int n from enrollments where user_id=$1 and course_id=$2`, [busy, sarf]))[0].n)).toBe(1);
  });

  it("leaves a student with no batch, but still enrolled, when the only open batch clashes", async () => {
    await reset();
    const busy = await student("Aisha");
    const y = await batch("Nahw evening");
    await put(y, busy);
    await session(owner, y, at("17:00"));
    const x = await batch("Sarf 5 pm", sarf, ",p_auto_fill=>true");
    await session(owner, x, at("17:00"));
    await su(`select enroll_user($1,$2)`, [sarf, busy]);
    expect(await activeBatches(busy)).toEqual([y]);
    expect(Number((await su(`select count(*)::int n from enrollments where user_id=$1 and course_id=$2`, [busy, sarf]))[0].n)).toBe(1);
  });

  it("skips a clashing line in the import with the reason, and takes the others", async () => {
    await reset();
    const busy = await student("Aisha"), free = await student("Bilal");
    const y = await batch("Nahw evening"), x = await batch("Sarf 5 pm");
    await put(y, busy);
    await session(owner, y, at("17:00"));
    await session(owner, x, at("17:00"));
    const emailOf = async (id: string) => (await su(`select email from auth.users where id=$1`, [id]))[0].email as string;
    const rows = [{ email: await emailOf(busy), name: "Aisha" }, { email: await emailOf(free), name: "Bilal" }];
    const r = (await q(owner, `select import_students($1,$2::jsonb,null,$3) r`, [academy, JSON.stringify(rows), x]))[0].r as { joined: number; skipped: number; problems: { reason: string }[] };
    expect(r.joined).toBe(1);
    expect(r.skipped).toBe(1);
    expect(r.problems[0].reason).toMatch(/Aisha cannot join "Sarf 5 pm"/);
    expect(await members(x)).toEqual([free]);
  });

  it("raises the clash as a state the sign-in step already treats as 'leave the place waiting'", async () => {
    await reset();
    const busy = await student("Aisha");
    const y = await batch("Nahw evening"), x = await batch("Sarf 5 pm");
    await put(y, busy);
    await session(owner, y, at("17:00"));
    await session(owner, x, at("17:00"));
    expect(await sqlstate(`select apply_student_import($1,$2,null,null,$3)`, [academy, busy, x])).toBe("55000");
    expect(await members(x)).toEqual([]);
  });
});

describe("one class at a time, when a batch comes back from the archive", () => {
  const setup = async (secondHour: string) => {
    await reset();
    const aisha = await student("Aisha");
    const a = await batch("Evening A"), b = await batch("Morning B");
    await put(a, aisha);
    await session(owner, a, at("17:00"));
    await su(`update academy_batches set status='archived' where id=$1`, [a]);
    await put(b, aisha);
    await session(owner, b, at(secondHour));
    return { a, b, aisha };
  };
  const restore = (a: string) => q(owner, `select save_batch(p_academy=>$1,p_id=>$2,p_name=>'Evening A',p_status=>'open')`, [academy, a]);

  it("is refused when its coming classes clash with the students' other classes, and stays archived", async () => {
    const { a } = await setup("17:00");
    const msg = await failure(owner, `select save_batch(p_academy=>$1,p_id=>$2,p_name=>'Evening A',p_status=>'open')`, [academy, a]);
    expect(msg).toMatch(/This batch cannot be brought back\. Its class on Tuesday 5 March from 5:00 pm to 5:30 pm is at the same time as "Morning B" for Aisha\./);
    expect((await su(`select status from academy_batches where id=$1`, [a]))[0].status).toBe("archived");
  });

  it("goes ahead when nothing clashes", async () => {
    const { a } = await setup("18:00");
    await expect(restore(a)).resolves.toBeTruthy();
    expect((await su(`select status from academy_batches where id=$1`, [a]))[0].status).toBe("open");
  });
});

describe("clashes that were there before the rule", () => {
  const makeOld = async () => {
    await reset();
    const s = await student("Aisha Old");
    const a = await batch("Old one"), b = await batch("Old two");
    await put(a, s);
    await put(b, s);
    await su(`alter table class_sessions disable trigger class_sessions_one_student`);
    try {
      await su(
        `insert into class_sessions (academy_id,batch_id,title,starts_at,ends_at) values
           ($1,$2,'Old',$4::timestamptz,$4::timestamptz + interval '30 minutes'), ($1,$3,'Old',$4::timestamptz,$4::timestamptz + interval '30 minutes'),
           ($1,$2,'Old',$5::timestamptz,$5::timestamptz + interval '30 minutes'), ($1,$3,'Old',$5::timestamptz,$5::timestamptz + interval '30 minutes')`,
        [academy, a, b, at("17:00"), at("17:00", "2030-03-12")],
      );
    } finally {
      await su(`alter table class_sessions enable trigger class_sessions_one_student`);
    }
    return { a, b, s };
  };

  it("are listed once per student and pair of batches, with how many times, for the office", async () => {
    const { a, b, s } = await makeOld();
    const rows = await q(classesAdmin, `select * from academy_student_clashes($1)`, [academy]);
    expect(rows).toHaveLength(1);
    expect(rows[0].student_id).toBe(s);
    expect(rows[0].student_name).toBe("Aisha Old");
    expect(Number(rows[0].clashes)).toBe(2);
    expect([rows[0].batch_a, rows[0].batch_b].sort()).toEqual([a, b].sort());
    expect(new Date(rows[0].first_at).toISOString()).toBe("2030-03-05T12:00:00.000Z");
    expect(new Date(rows[0].first_end).toISOString()).toBe("2030-03-05T12:30:00.000Z");
  });

  it("are listed for a classes administrator and the owner only", async () => {
    await makeOld();
    await expect(q(owner, `select * from academy_student_clashes($1)`, [academy])).resolves.toHaveLength(1);
    expect(await failure(studentsAdmin, `select * from academy_student_clashes($1)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(teacherA, `select * from academy_student_clashes($1)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(outsider, `select * from academy_student_clashes($1)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(null, `select * from academy_student_clashes($1)`, [academy])).toBeTruthy();
    expect(await failure(owner, `select * from academy_student_clashes($1)`, [other])).toMatch(/Not allowed/);
  });

  it("stop being listed once a class is cancelled, or a batch is archived", async () => {
    const { a, b } = await makeOld();
    await su(`update class_sessions set status='cancelled' where batch_id=$1 and starts_at = $2::timestamptz`, [b, at("17:00")]);
    await su(`update class_sessions set status='cancelled' where batch_id=$1 and starts_at = $2::timestamptz`, [b, at("17:00", "2030-03-12")]);
    expect(await q(owner, `select * from academy_student_clashes($1)`, [academy])).toHaveLength(0);
    // Bringing the classes back is itself refused by the rule, so the old state is put back with the trigger off.
    await su(`alter table class_sessions disable trigger class_sessions_one_student`);
    try {
      await su(`update class_sessions set status='scheduled' where batch_id=$1`, [b]);
    } finally {
      await su(`alter table class_sessions enable trigger class_sessions_one_student`);
    }
    expect(await q(owner, `select * from academy_student_clashes($1)`, [academy])).toHaveLength(1);
    await su(`update academy_batches set status='archived' where id=$1`, [a]);
    expect(await q(owner, `select * from academy_student_clashes($1)`, [academy])).toHaveLength(0);
  });

  it("are not listed when the classes are over", async () => {
    await reset();
    const s = await student();
    const a = await batch("Past one"), b = await batch("Past two");
    await put(a, s);
    await put(b, s);
    await su(`alter table class_sessions disable trigger class_sessions_one_student`);
    try {
      await su(`insert into class_sessions (academy_id,batch_id,title,starts_at,ends_at) values ($1,$2,'Old',now() - interval '3 days',now() - interval '3 days' + interval '30 minutes'), ($1,$3,'Old',now() - interval '3 days',now() - interval '3 days' + interval '30 minutes')`, [academy, a, b]);
    } finally {
      await su(`alter table class_sessions enable trigger class_sessions_one_student`);
    }
    expect(await q(owner, `select * from academy_student_clashes($1)`, [academy])).toHaveLength(0);
  });
});

describe("the functions behind the rule, and four small helpers, are not callable from outside", () => {
  it("keeps the helper and the trigger functions away from signed-in people", async () => {
    const batchId = await batch("Some batch");
    expect(await failure(owner, `select * from student_clashes($1)`, [batchId])).toMatch(/permission denied/i);
    expect(await failure(owner, `select student_clash_text($1,null,null,null,'join')`, [batchId])).toMatch(/permission denied/i);
    expect(await failure(owner, `select class_sessions_one_student()`)).toMatch(/permission denied/i);
    expect(await failure(owner, `select batch_students_one_class()`)).toMatch(/permission denied/i);
    expect(await failure(owner, `select academy_batches_free_students()`)).toMatch(/permission denied/i);
    expect(await failure(owner, `select auto_assign_batch($1,$2)`, [sarf, owner])).toMatch(/permission denied/i);
    expect(await failure(null, `select * from student_clashes($1)`, [batchId])).toMatch(/permission denied/i);
  });

  it("closes the name, storage and access helpers to everyone who is not the database itself", async () => {
    expect(await failure(owner, `select qa_author_name($1)`, [owner])).toMatch(/permission denied/i);
    expect(await failure(owner, `select academy_storage_limit_bytes($1)`, [academy])).toMatch(/permission denied/i);
    expect(await failure(owner, `select academy_storage_used_bytes($1)`, [academy])).toMatch(/permission denied/i);
    expect(await failure(owner, `select has_entitlement($1::uuid, 'platform'::public.entitlement_scope, $1::uuid)`, [owner])).toMatch(/permission denied/i);
    expect(await failure(null, `select qa_author_name($1)`, [owner])).toMatch(/permission denied/i);
  });

  it("says so in the migration file, for every role that the real project would otherwise allow", () => {
    const sql = readFileSync("supabase/migrations/20270103000074_student_one_class_at_a_time.sql", "utf8").replace(/\r\n/g, "\n");
    for (const fn of [
      "student_clashes(uuid, uuid[], timestamptz, timestamptz)",
      "student_clash_text(uuid, uuid[], timestamptz, timestamptz, text)",
      "class_sessions_one_student()",
      "batch_students_one_class()",
      "academy_batches_free_students()",
      "auto_assign_batch(uuid, uuid)",
      "apply_student_import(uuid, uuid, text, uuid, uuid, text)",
      "qa_author_name(uuid)",
      "academy_storage_limit_bytes(uuid)",
      "academy_storage_used_bytes(uuid)",
      "has_entitlement(uuid, public.entitlement_scope, uuid)",
    ]) {
      expect(sql, fn).toContain(`revoke all on function public.${fn} from public, anon, authenticated;`);
    }
    for (const fn of ["add_batch_students(uuid, uuid[])", "academy_student_clashes(uuid)"]) {
      expect(sql, fn).toContain(`revoke execute on function public.${fn} from public, anon;`);
      expect(sql, fn).toContain(`grant execute on function public.${fn} to authenticated;`);
    }
  });
});
