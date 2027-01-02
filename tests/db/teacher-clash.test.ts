import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 73: one teacher, one class at a time. Whatever the screen, the database refuses a class that overlaps another class of the same
// teacher, names the class it clashes with, and leaves the timetable as it was. Cancelled classes and archived batches do not count.

let db: Db;
let owner: string, classesAdmin: string, studentsAdmin: string, otherOwner: string, teacherA: string, teacherB: string, outsider: string;
let academy: string, other: string, sarf: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};

// A Tuesday in 2030, in Pakistan time (+05): every test uses fixed times so a clash is a matter of arithmetic, not of the clock.
const at = (hhmm: string, day = "2030-03-05") => `${day} ${hhmm}+05`;

const batch = async (name: string, teacher: string | null) =>
  (await q(owner, `select save_batch(p_academy=>$1,p_name=>$2,p_teacher=>$3) id`, [academy, name, teacher]))[0].id as string;
const session = (user: string | null, b: string, start: string, minutes = 30, extra = "") =>
  q(user, `select save_session(p_batch=>$1,p_title=>'Class',p_starts_at=>$2::timestamptz,p_minutes=>$3${extra}) id`, [b, start, minutes]).then((r) => r[0].id as string);
const weekly = (user: string | null, b: string, days: number[], time: string, weeks = 2, from = "2030-03-04") =>
  q(user, `select schedule_sessions(p_batch=>$1,p_title=>'Weekly',p_weekdays=>$2::int[],p_start_time=>$3::time,p_minutes=>30,p_from=>$4::date,p_weeks=>$5) n`, [b, days, time, from, weeks]).then((r) => Number(r[0].n));
const count = async (b: string) => Number((await su(`select count(*)::int n from class_sessions where batch_id=$1`, [b]))[0].n);
const reset = async () => {
  await su(`delete from class_sessions`);
  await su(`delete from batch_students`);
  await su(`delete from academy_batches`);
  await su(`delete from enrollments`);
};

beforeAll(async () => {
  db = await createDb();
  [owner, classesAdmin, studentsAdmin, otherOwner, teacherA, teacherB, outsider] = await Promise.all(
    ["owner", "classesAdmin", "studentsAdmin", "otherOwner", "Ustadh Alpha", "Ustadh Beta", "Ustadh Outside"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Clash Academy','clash-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Clash Academy','other-clash-academy') r`))[0].r;
  await su(`update academies set status='active'`);
  await su(
    `insert into memberships (academy_id,user_id,role,scopes) values ($1,$2,'academy_admin',array['classes']), ($1,$3,'academy_admin',array['students']), ($1,$4,'instructor',null), ($1,$5,'instructor',null)`,
    [academy, classesAdmin, studentsAdmin, teacherA, teacherB],
  );
  await su(`insert into memberships (academy_id,user_id,role) values ($1,$2,'instructor')`, [other, outsider]);
  sarf = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'sarf','Sarf Basics',$2) returning id`, [academy, owner]))[0].id;
});

describe("one class at a time, for one class", () => {
  it("refuses a second class at the same time and names the first one", async () => {
    await reset();
    const a = await batch("Evening Qaida", teacherA), b = await batch("Daily Duas", teacherA);
    await session(owner, a, at("17:00"));
    const msg = await failure(owner, `select save_session(p_batch=>$1,p_title=>'Dua',p_starts_at=>$2::timestamptz,p_minutes=>30)`, [b, at("17:00")]);
    expect(msg).toMatch(/Ustadh Alpha already has "Evening Qaida" on Tuesday 5 March from 5:00 pm to 5:30 pm/);
    expect(msg).toMatch(/cannot take two classes at the same time/);
    expect(await count(b)).toBe(0);
  });

  it("refuses a class that only partly overlaps, from either side", async () => {
    await reset();
    const a = await batch("First", teacherA), b = await batch("Second", teacherA);
    await session(owner, a, at("17:00"), 30);
    expect(await failure(owner, `select save_session(p_batch=>$1,p_title=>'Late start',p_starts_at=>$2::timestamptz,p_minutes=>30)`, [b, at("17:20")])).toMatch(/already has "First"/);
    expect(await failure(owner, `select save_session(p_batch=>$1,p_title=>'Early start',p_starts_at=>$2::timestamptz,p_minutes=>30)`, [b, at("16:40")])).toMatch(/already has "First"/);
    // A long class swallowing a short one.
    expect(await failure(owner, `select save_session(p_batch=>$1,p_title=>'Long',p_starts_at=>$2::timestamptz,p_minutes=>120)`, [b, at("16:00")])).toMatch(/already has "First"/);
  });

  it("allows classes that touch but do not overlap, and a free hour", async () => {
    await reset();
    const a = await batch("First", teacherA), b = await batch("Second", teacherA);
    await session(owner, a, at("17:00"), 30);
    await expect(session(owner, b, at("17:30"), 30)).resolves.toBeTruthy();   // starts the minute the first ends
    await expect(session(owner, b, at("16:30"), 30)).resolves.toBeTruthy();   // ends the minute the first starts
    await expect(session(owner, b, at("19:00"), 30)).resolves.toBeTruthy();
    expect(await count(b)).toBe(3);
  });

  it("does not mind the same hour for a different teacher, a batch with no teacher, or another day", async () => {
    await reset();
    const a = await batch("Alpha class", teacherA), b = await batch("Beta class", teacherB), c = await batch("Nobody yet", null);
    await session(owner, a, at("17:00"));
    await expect(session(owner, b, at("17:00"))).resolves.toBeTruthy();
    await expect(session(owner, c, at("17:00"))).resolves.toBeTruthy();
    await expect(session(owner, a, at("17:00", "2030-03-06"))).resolves.toBeTruthy();
  });

  it("frees the hour when a class is cancelled, and refuses to bring it back into a clash", async () => {
    await reset();
    const a = await batch("First", teacherA), b = await batch("Second", teacherA);
    const first = await session(owner, a, at("17:00"));
    await q(owner, `select save_session(p_batch=>$1,p_id=>$2,p_title=>'Class',p_starts_at=>$3::timestamptz,p_minutes=>30,p_status=>'cancelled')`, [a, first, at("17:00")]);
    await expect(session(owner, b, at("17:00"))).resolves.toBeTruthy();
    const msg = await failure(owner, `select save_session(p_batch=>$1,p_id=>$2,p_title=>'Class',p_starts_at=>$3::timestamptz,p_minutes=>30,p_status=>'scheduled')`, [a, first, at("17:00")]);
    expect(msg).toMatch(/already has "Second"/);
  });

  it("refuses moving a class onto another of the teacher's classes, but lets it keep its own place", async () => {
    await reset();
    const a = await batch("First", teacherA), b = await batch("Second", teacherA);
    await session(owner, a, at("17:00"));
    const mine = await session(owner, b, at("18:00"));
    expect(await failure(owner, `select save_session(p_batch=>$1,p_id=>$2,p_title=>'Class',p_starts_at=>$3::timestamptz,p_minutes=>30)`, [b, mine, at("17:10")])).toMatch(/already has "First"/);
    // Renaming it where it stands is not a clash with itself.
    await expect(q(owner, `select save_session(p_batch=>$1,p_id=>$2,p_title=>'Renamed',p_starts_at=>$3::timestamptz,p_minutes=>30)`, [b, mine, at("18:00")])).resolves.toBeTruthy();
  });

  it("ignores the classes of an archived batch", async () => {
    await reset();
    const a = await batch("Old batch", teacherA), b = await batch("New batch", teacherA);
    await session(owner, a, at("17:00"));
    await su(`update academy_batches set status='archived' where id=$1`, [a]);
    await expect(session(owner, b, at("17:00"))).resolves.toBeTruthy();
  });
});

describe("one class at a time, for a weekly timetable", () => {
  it("lays out a free timetable as before and does nothing the second time", async () => {
    await reset();
    const a = await batch("Weekly", teacherA);
    expect(await weekly(owner, a, [1, 3], "17:00", 2)).toBe(4);
    expect(await weekly(owner, a, [1, 3], "17:00", 2)).toBe(0);
    expect(await count(a)).toBe(4);
  });

  it("refuses the whole timetable when any class would clash, and says how many", async () => {
    await reset();
    const a = await batch("Taken", teacherA), b = await batch("Wants in", teacherA);
    await session(owner, a, at("17:00", "2030-03-11"));      // Monday 11 March
    await session(owner, a, at("17:00", "2030-03-13"));      // Wednesday 13 March
    const msg = await failure(owner, `select schedule_sessions(p_batch=>$1,p_title=>'Weekly',p_weekdays=>'{1,3}'::int[],p_start_time=>'17:00'::time,p_minutes=>30,p_from=>'2030-03-04'::date,p_weeks=>2)`, [b]);
    expect(msg).toMatch(/already has "Taken" on Monday 11 March from 5:00 pm to 5:30 pm/);
    expect(msg).toMatch(/1 more classes? in this timetable clash as well\. Nothing was added\./);
    expect(await count(b)).toBe(0);
  });

  it("goes ahead when the same hour is free on the days asked for", async () => {
    await reset();
    const a = await batch("Taken", teacherA), b = await batch("Other days", teacherA);
    await session(owner, a, at("17:00", "2030-03-11"));      // Monday
    expect(await weekly(owner, b, [2, 4], "17:00", 2)).toBe(4);
  });
});

describe("one class at a time, when a batch is given to a teacher", () => {
  it("refuses a teacher who is busy at the batch's coming classes, and names the clash", async () => {
    await reset();
    const a = await batch("Alpha busy", teacherA), b = await batch("Needs a teacher", null);
    await session(owner, a, at("17:00"));
    await session(owner, b, at("17:00", "2030-03-12"));
    await session(owner, b, at("17:10"));
    const msg = await failure(owner, `select save_batch(p_academy=>$1,p_id=>$2,p_name=>'Needs a teacher',p_teacher=>$3)`, [academy, b, teacherA]);
    expect(msg).toMatch(/This batch cannot be given to that teacher\. Ustadh Alpha already has "Alpha busy"/);
    expect((await su(`select teacher_id from academy_batches where id=$1`, [b]))[0].teacher_id).toBeNull();
  });

  it("gives the batch to a teacher who is free, and lets a teacher change keep the same teacher", async () => {
    await reset();
    const a = await batch("Alpha busy", teacherA), b = await batch("Needs a teacher", null);
    await session(owner, a, at("17:00"));
    await session(owner, b, at("17:00"));
    await expect(q(owner, `select save_batch(p_academy=>$1,p_id=>$2,p_name=>'Needs a teacher',p_teacher=>$3)`, [academy, b, teacherB])).resolves.toBeTruthy();
    // Editing the name of a batch that already has a teacher does not re-check the teacher.
    await expect(q(owner, `select save_batch(p_academy=>$1,p_id=>$2,p_name=>'Renamed batch',p_teacher=>$3)`, [academy, b, teacherB])).resolves.toBeTruthy();
  });

  it("does not count classes that are over or cancelled", async () => {
    await reset();
    const a = await batch("Alpha busy", teacherA), b = await batch("Needs a teacher", null);
    const busy = await session(owner, a, at("17:00"));
    await session(owner, b, at("17:00"));
    await su(`update class_sessions set status='cancelled' where id=$1`, [busy]);
    await expect(q(owner, `select save_batch(p_academy=>$1,p_id=>$2,p_name=>'Needs a teacher',p_teacher=>$3)`, [academy, b, teacherA])).resolves.toBeTruthy();
  });
});

describe("one class at a time, for a one-to-one class", () => {
  it("sets up nothing at all when the teacher is busy", async () => {
    await reset();
    const a = await batch("Group class", teacherA);
    await session(owner, a, at("17:00", "2030-03-11"));      // Monday 11 March
    const pupil = await newUser(db, "Pupil Clash");
    await su(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student','active')`, [academy, pupil]);
    const msg = await failure(owner,
      `select setup_one_to_one(p_academy=>$1,p_student=>$2,p_course=>$3,p_teacher=>$4,p_weekdays=>'{1}'::int[],p_start_time=>'17:00'::time,p_join_url=>'https://meet.example.com/abc',p_minutes=>30,p_from=>'2030-03-04'::date,p_weeks=>2)`,
      [academy, pupil, sarf, teacherA]);
    expect(msg).toMatch(/already has "Group class"/);
    expect(Number((await su(`select count(*)::int n from academy_batches where kind='one_to_one'`))[0].n)).toBe(0);
    expect(Number((await su(`select count(*)::int n from batch_students where student_id=$1`, [pupil]))[0].n)).toBe(0);
  });
});

describe("clashes that were there before the rule", () => {
  const makeOld = async () => {
    await reset();
    const a = await batch("Old one", teacherA), b = await batch("Old two", teacherA);
    await su(`alter table class_sessions disable trigger class_sessions_one_teacher`);
    try {
      await su(`insert into class_sessions (academy_id,batch_id,title,starts_at,ends_at) values ($1,$2,'Old',$4::timestamptz,$4::timestamptz + interval '30 minutes'), ($1,$3,'Old',$4::timestamptz,$4::timestamptz + interval '30 minutes')`, [academy, a, b, at("17:00")]);
      await su(`insert into class_sessions (academy_id,batch_id,title,starts_at,ends_at) values ($1,$2,'Old',$4::timestamptz,$4::timestamptz + interval '30 minutes'), ($1,$3,'Old',$4::timestamptz,$4::timestamptz + interval '30 minutes')`, [academy, a, b, at("17:00", "2030-03-12")]);
    } finally {
      await su(`alter table class_sessions enable trigger class_sessions_one_teacher`);
    }
    return { a, b };
  };

  it("can still be marked held, which is not a move", async () => {
    await makeOld();
    await expect(su(`update class_sessions set status='held' where starts_at = $1::timestamptz`, [at("17:00")])).resolves.toBeTruthy();
    await expect(su(`update class_sessions set reminder_sent_at = now()`)).resolves.toBeTruthy();
  });

  it("are listed once per pair of batches, with how many times, for the office", async () => {
    const { a, b } = await makeOld();
    const rows = await q(classesAdmin, `select * from academy_teacher_clashes($1)`, [academy]);
    expect(rows).toHaveLength(1);
    expect(rows[0].teacher_name).toBe("Ustadh Alpha");
    expect(Number(rows[0].clashes)).toBe(2);
    expect([rows[0].batch_a, rows[0].batch_b].sort()).toEqual([a, b].sort());
    expect(new Date(rows[0].first_at).toISOString()).toBe("2030-03-05T12:00:00.000Z");
    expect(new Date(rows[0].first_end).toISOString()).toBe("2030-03-05T12:30:00.000Z");
  });

  it("are listed for a classes administrator and the owner only", async () => {
    await makeOld();
    await expect(q(owner, `select * from academy_teacher_clashes($1)`, [academy])).resolves.toHaveLength(1);
    expect(await failure(studentsAdmin, `select * from academy_teacher_clashes($1)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(teacherA, `select * from academy_teacher_clashes($1)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(outsider, `select * from academy_teacher_clashes($1)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(null, `select * from academy_teacher_clashes($1)`, [academy])).toBeTruthy();
    expect(await failure(owner, `select * from academy_teacher_clashes($1)`, [other])).toMatch(/Not allowed/);
  });

  it("stop being listed once one of the batches has another teacher", async () => {
    const { b } = await makeOld();
    await su(`update class_sessions set status='cancelled' where batch_id=$1`, [b]);
    expect(await q(owner, `select * from academy_teacher_clashes($1)`, [academy])).toHaveLength(0);
  });

  it("are not listed for a batch whose classes are over", async () => {
    await reset();
    const a = await batch("Past one", teacherA), b = await batch("Past two", teacherA);
    await su(`alter table class_sessions disable trigger class_sessions_one_teacher`);
    try {
      await su(`insert into class_sessions (academy_id,batch_id,title,starts_at,ends_at) values ($1,$2,'Old',now() - interval '3 days',now() - interval '3 days' + interval '30 minutes'), ($1,$3,'Old',now() - interval '3 days',now() - interval '3 days' + interval '30 minutes')`, [academy, a, b]);
    } finally {
      await su(`alter table class_sessions enable trigger class_sessions_one_teacher`);
    }
    expect(await q(owner, `select * from academy_teacher_clashes($1)`, [academy])).toHaveLength(0);
  });
});

describe("the functions behind the rule are not callable from outside", () => {
  it("keeps the helper and the trigger functions away from signed-in people", async () => {
    expect(await failure(owner, `select teacher_clash_text($1,now(),now() + interval '1 hour')`, [teacherA])).toMatch(/permission denied/i);
    expect(await failure(owner, `select class_sessions_one_teacher()`)).toMatch(/permission denied/i);
    expect(await failure(owner, `select academy_batches_one_teacher()`)).toMatch(/permission denied/i);
  });
});
