import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

let db: Db;
let owner: string, fullAdmin: string, classesHelper: string, feesHelper: string, teacher: string, otherTeacher: string, otherOwner: string;
let s1: string, s2: string, s3: string, outsider: string, pausedStudent: string;
let academy: string, other: string, course: string, otherCourse: string;
let batch: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const saveBatch = (user: string | null, args: Record<string, unknown> = {}) => {
  const a = { academy, id: null, name: "Evening Batch", course: null, teacher: null, url: null, starts: null, ends: null, capacity: null, description: null, status: "open", ...args };
  return q(user, `select save_batch(p_academy=>$1,p_id=>$2,p_name=>$3,p_course=>$4,p_teacher=>$5,p_join_url=>$6,p_starts_on=>$7,p_ends_on=>$8,p_capacity=>$9,p_description=>$10,p_status=>$11) id`,
    [a.academy, a.id, a.name, a.course, a.teacher, a.url, a.starts, a.ends, a.capacity, a.description, a.status]);
};
const hoursFromNow = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
const newSession = async (user: string | null, b: string, startsAt: string, extra: Record<string, unknown> = {}) => {
  const a = { title: "Lesson", minutes: 60, url: null, note: null, status: "scheduled", id: null, ...extra };
  return (await q(user, `select save_session(p_batch=>$1,p_id=>$2,p_title=>$3,p_starts_at=>$4,p_minutes=>$5,p_join_url=>$6,p_note=>$7,p_status=>$8) id`,
    [b, a.id, a.title, startsAt, a.minutes, a.url, a.note, a.status]))[0].id as string;
};

beforeAll(async () => {
  db = await createDb();
  [owner, fullAdmin, classesHelper, feesHelper, teacher, otherTeacher, otherOwner, s1, s2, s3, outsider, pausedStudent] = await Promise.all(
    ["owner", "fullAdmin", "classesHelper", "feesHelper", "teacher", "otherTeacher", "otherOwner", "s1", "s2", "s3", "outsider", "paused"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Classroom Academy','classroom-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Academy','other-academy') r`))[0].r;
  await db.exec(`update academies set status='active'`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values
       ($1,$2,'academy_admin',null), ($1,$3,'academy_admin',array['classes']), ($1,$4,'academy_admin',array['fees']),
       ($1,$5,'instructor',null), ($1,$6,'instructor',null),
       ($1,$7,'student',null), ($1,$8,'student',null), ($1,$9,'student',null), ($10,$11,'student',null)`,
    [academy, fullAdmin, classesHelper, feesHelper, teacher, otherTeacher, s1, s2, s3, other, outsider],
  );
  await db.query(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student','suspended')`, [academy, pausedStudent]);
  course = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'sarf','Sarf Basics',$2) returning id`, [academy, owner]))[0].id;
  otherCourse = (await q(otherOwner, `insert into courses (academy_id,slug,title,created_by) values ($1,'nahw','Nahw',$2) returning id`, [other, otherOwner]))[0].id;
});

describe("batches", () => {
  it("the owner, a full administrator and a classes helper can create one", async () => {
    for (const [u, n] of [[owner, "Owner Batch"], [fullAdmin, "Admin Batch"], [classesHelper, "Helper Batch"]] as const) {
      expect(typeof (await saveBatch(u, { name: n }))[0].id, n).toBe("string");
    }
  });

  it("a fees helper, a teacher, a student, another academy's owner and a visitor cannot", async () => {
    for (const u of [feesHelper, teacher, s1, otherOwner]) expect(await failure(u, `select save_batch(p_academy=>'${academy}',p_name=>'Sneaky')`), String(u)).toMatch(/Not allowed/);
    expect(await failure(null, `select save_batch(p_academy=>'${academy}',p_name=>'Sneaky')`)).toMatch(/permission denied/);
  });

  it("clients cannot write the tables directly", async () => {
    expect(await failure(owner, `insert into academy_batches (academy_id,name) values ('${academy}','Direct')`)).toMatch(/permission denied/);
    expect(await failure(owner, `update academy_batches set name='Direct' where academy_id='${academy}'`)).toMatch(/permission denied/);
    expect(await failure(owner, `delete from academy_batches where academy_id='${academy}'`)).toMatch(/permission denied/);
  });

  it("checks the name, link, dates, course and teacher", async () => {
    expect(await failure(owner, `select save_batch(p_academy=>$1,p_name=>'A')`, [academy])).toMatch(/name of 2 to 80/);
    expect(await failure(owner, `select save_batch(p_academy=>$1,p_name=>'Link one',p_join_url=>'http://zoom.us/j/1')`, [academy])).toMatch(/https:\/\//);
    expect(await failure(owner, `select save_batch(p_academy=>$1,p_name=>'Link two',p_join_url=>'javascript:alert(1)')`, [academy])).toMatch(/https:\/\//);
    expect(await failure(owner, `select save_batch(p_academy=>$1,p_name=>'Dates',p_starts_on=>'2027-02-01',p_ends_on=>'2027-01-01')`, [academy])).toMatch(/end date is before/);
    expect(await failure(owner, `select save_batch(p_academy=>$1,p_name=>'Course',p_course=>$2)`, [academy, otherCourse])).toMatch(/does not belong/);
    expect(await failure(owner, `select save_batch(p_academy=>$1,p_name=>'Teacher',p_teacher=>$2)`, [academy, s1])).toMatch(/team/);
    expect(await failure(owner, `select save_batch(p_academy=>$1,p_name=>'Status',p_status=>'gone')`, [academy])).toMatch(/Choose open/);
    expect(await failure(owner, `select save_batch(p_academy=>$1,p_name=>'Cap',p_capacity=>0)`, [academy])).toBeTruthy();
  });

  it("refuses a second batch with the same name, but not an archived one", async () => {
    await saveBatch(owner, { name: "Morning Batch" });
    expect(await failure(owner, `select save_batch(p_academy=>$1,p_name=>'morning batch')`, [academy])).toMatch(/already have a batch/);
    const id = (await q(owner, `select id from academy_batches where name='Morning Batch'`))[0].id;
    await saveBatch(owner, { id, name: "Morning Batch", status: "archived" });
    expect(await failure(owner, `select save_batch(p_academy=>$1,p_name=>'Morning Batch')`, [academy])).toBeNull();
  });

  it("will not edit a batch through another academy", async () => {
    const id = (await q(owner, `select id from academy_batches where name='Owner Batch'`))[0].id;
    expect(await failure(otherOwner, `select save_batch(p_academy=>$1,p_id=>$2,p_name=>'Hijack')`, [other, id])).toMatch(/Batch not found/);
    expect(await failure(owner, `select save_batch(p_academy=>$1,p_id=>$2,p_name=>'Hijack')`, [other, id])).toMatch(/Not allowed/);
  });

  it("is set up for the rest of the tests", async () => {
    batch = (await saveBatch(owner, { name: "Sarf Evening", course, teacher, url: "https://meet.example.com/sarf", capacity: 2 }))[0].id;
    expect(batch).toBeTruthy();
  });
});

describe("students in a batch", () => {
  it("only active students of this academy can be added", async () => {
    expect(await failure(owner, `select add_batch_students($1, array[$2]::uuid[])`, [batch, outsider])).toMatch(/Only active students/);
    expect(await failure(owner, `select add_batch_students($1, array[$2]::uuid[])`, [batch, pausedStudent])).toMatch(/Only active students/);
    expect(await failure(owner, `select add_batch_students($1, array[$2]::uuid[])`, [batch, teacher])).toMatch(/Only active students/);
    expect(await failure(owner, `select add_batch_students($1, '{}'::uuid[])`, [batch])).toMatch(/at least one/);
  });

  it("adds students, ignores repeats, and honours the capacity", async () => {
    expect((await q(classesHelper, `select add_batch_students($1, array[$2,$3,$2]::uuid[]) n`, [batch, s1, s2]))[0].n).toBe(2);
    expect((await q(owner, `select add_batch_students($1, array[$2]::uuid[]) n`, [batch, s1]))[0].n).toBe(0);
    expect(await failure(owner, `select add_batch_students($1, array[$2]::uuid[])`, [batch, s3])).toMatch(/room for 0 more/);
    expect(await failure(owner, `select save_batch(p_academy=>$1,p_id=>$2,p_name=>'Sarf Evening',p_capacity=>1)`, [academy, batch])).toMatch(/already has 2 students/);
  });

  it("a teacher or a fees helper cannot change who is in the batch", async () => {
    for (const u of [teacher, feesHelper, s1]) {
      expect(await failure(u, `select add_batch_students($1, array[$2]::uuid[])`, [batch, s3]), String(u)).toMatch(/Batch not found/);
      expect(await failure(u, `select remove_batch_student($1,$2)`, [batch, s1]), String(u)).toMatch(/Batch not found/);
    }
  });

  it("removing a student frees a place and they can be added back", async () => {
    await q(owner, `select remove_batch_student($1,$2)`, [batch, s2]);
    expect(await failure(owner, `select remove_batch_student($1,$2)`, [batch, s2])).toMatch(/not in this batch/);
    expect((await q(owner, `select add_batch_students($1, array[$2]::uuid[]) n`, [batch, s3]))[0].n).toBe(1);
    await q(owner, `select remove_batch_student($1,$2)`, [batch, s3]);
    expect((await q(owner, `select add_batch_students($1, array[$2]::uuid[]) n`, [batch, s2]))[0].n).toBe(1);
  });

  it("the roster is for the people who run the batch", async () => {
    const roster = await q(teacher, `select * from batch_roster($1)`, [batch]);
    expect(roster.filter((r) => r.status === "active").map((r) => r.student_id).sort()).toEqual([s1, s2].sort());
    expect(roster[0]).not.toHaveProperty("email");
    for (const u of [otherTeacher, feesHelper, s1, otherOwner]) expect(await failure(u, `select * from batch_roster($1)`, [batch]), String(u)).toMatch(/Batch not found/);
  });
});

describe("who sees a batch", () => {
  it("staff, the assigned teacher and its students do; other students, teachers and academies do not", async () => {
    for (const u of [owner, fullAdmin, classesHelper, teacher, s1, s2]) expect(await q(u, `select 1 from academy_batches where id=$1`, [batch]), String(u)).toHaveLength(1);
    for (const u of [otherTeacher, feesHelper, s3, outsider, pausedStudent, otherOwner, stranger()]) expect(await q(u, `select 1 from academy_batches where id=$1`, [batch]), String(u)).toHaveLength(0);
  });

  it("a visitor who is not signed in sees nothing", async () => {
    expect(await failure(null, `select 1 from academy_batches`)).toMatch(/permission denied/);
  });

  it("the student directory shows names only, to the right people", async () => {
    const rows = await q(classesHelper, `select * from student_directory($1)`, [academy]);
    expect(rows.map((r) => r.user_id).sort()).toEqual([s1, s2, s3, pausedStudent].sort());
    expect(rows[0]).not.toHaveProperty("email");
    expect(await q(feesHelper, `select * from student_directory($1)`, [academy])).toHaveLength(4);
    for (const u of [teacher, s1, otherOwner]) expect(await failure(u, `select * from student_directory($1)`, [academy]), String(u)).toMatch(/Not allowed/);
  });
});

function stranger() { return "00000000-0000-0000-0000-00000000dead"; }

describe("class sessions", () => {
  it("the assigned teacher can add a class and it follows the batch link (migration 68: it is not copied)", async () => {
    const id = await newSession(teacher, batch, hoursFromNow(-48), { title: "Past class" });
    const row = (await q(owner, `select s.join_url, coalesce(s.join_url, b.join_url) as effective from class_sessions s join academy_batches b on b.id = s.batch_id where s.id=$1`, [id]))[0];
    expect(row.join_url).toBeNull();
    expect(row.effective).toBe("https://meet.example.com/sarf");
  });

  it("another teacher, a fees helper and students cannot add one", async () => {
    for (const u of [otherTeacher, feesHelper, s1]) expect(await failure(u, `select save_session(p_batch=>$1,p_title=>'No',p_starts_at=>now())`, [batch]), String(u)).toMatch(/Batch not found/);
  });

  it("checks the title, length, link and double booking", async () => {
    const t = hoursFromNow(200);
    expect(await failure(owner, `select save_session(p_batch=>$1,p_title=>'X',p_starts_at=>$2)`, [batch, t])).toMatch(/title/);
    expect(await failure(owner, `select save_session(p_batch=>$1,p_title=>'Okay',p_starts_at=>$2,p_minutes=>5)`, [batch, t])).toMatch(/10 minutes to 8 hours/);
    expect(await failure(owner, `select save_session(p_batch=>$1,p_title=>'Okay',p_starts_at=>$2,p_join_url=>'ftp://x.example.com/a')`, [batch, t])).toMatch(/https:\/\//);
    expect(await failure(owner, `select save_session(p_batch=>$1,p_title=>'Okay')`, [batch])).toMatch(/date and time/);
    await newSession(owner, batch, t);
    expect(await failure(owner, `select save_session(p_batch=>$1,p_title=>'Again',p_starts_at=>$2)`, [batch, t])).toMatch(/already has a class at that time/);
  });

  it("can change a class's link and time, and cancel it", async () => {
    const id = await newSession(owner, batch, hoursFromNow(300));
    await newSession(owner, batch, hoursFromNow(301), { id, url: "https://zoom.us/j/123", status: "cancelled", title: "Moved" });
    const row = (await q(owner, `select join_url, status, title from class_sessions where id=$1`, [id]))[0];
    expect(row).toEqual({ join_url: "https://zoom.us/j/123", status: "cancelled", title: "Moved" });
  });

  it("a cancelled class can be put back on the timetable at a new time, and the wrong people cannot edit it", async () => {
    const id = await newSession(owner, batch, hoursFromNow(500), { title: "Evening" });
    await newSession(owner, batch, hoursFromNow(500), { id, status: "cancelled", title: "Evening" });
    await newSession(owner, batch, hoursFromNow(503), { id, status: "scheduled", title: "Evening, moved", minutes: 45, note: "Bring your mushaf", url: "https://zoom.us/j/456" });
    const row = (await q(owner, `select status, title, note, join_url, (ends_at - starts_at) = interval '45 minutes' as is45 from class_sessions where id=$1`, [id]))[0];
    expect(row).toEqual({ status: "scheduled", title: "Evening, moved", note: "Bring your mushaf", join_url: "https://zoom.us/j/456", is45: true });
    for (const u of [otherOwner, otherTeacher, feesHelper, s1]) {
      expect(await failure(u, `select save_session(p_batch=>$1,p_id=>$2,p_title=>'Hijack',p_starts_at=>$3)`, [batch, id, hoursFromNow(600)]), String(u)).toMatch(/Batch not found/);
    }
    expect((await q(owner, `select title from class_sessions where id=$1`, [id]))[0].title).toBe("Evening, moved");
  });

  it("students of the batch see its classes, others do not", async () => {
    expect((await q(s1, `select 1 from class_sessions where batch_id=$1`, [batch])).length).toBeGreaterThan(0);
    for (const u of [s3, outsider, otherTeacher, feesHelper]) expect(await q(u, `select 1 from class_sessions where batch_id=$1`, [batch]), String(u)).toHaveLength(0);
  });

  it("a class with no attendance can be deleted; one with attendance cannot", async () => {
    const free = await newSession(owner, batch, hoursFromNow(400));
    await q(owner, `select delete_session($1)`, [free]);
    expect(await q(owner, `select 1 from class_sessions where id=$1`, [free])).toHaveLength(0);
    const taken = await newSession(owner, batch, hoursFromNow(-30), { title: "Taken" });
    await q(teacher, `select mark_attendance($1, $2::jsonb)`, [taken, JSON.stringify([{ student_id: s1, status: "present" }])]);
    expect(await failure(owner, `select delete_session($1)`, [taken])).toMatch(/Cancel it instead/);
    expect(await failure(otherTeacher, `select delete_session($1)`, [free])).toMatch(/Class not found/);
  });
});

describe("weekly timetable", () => {
  let tt: string;
  beforeAll(async () => { tt = (await saveBatch(owner, { name: "Timetable Batch", url: "https://meet.example.com/tt" }))[0].id; });
  const schedule = (user: string | null, extra = "") =>
    q(user, `select schedule_sessions(p_batch=>$1,p_title=>'Class',p_weekdays=>array[1,3],p_start_time=>'17:30',p_minutes=>45,p_from=>current_date,p_weeks=>4${extra}) n`, [tt]);

  it("creates one class per chosen weekday per week, in the academy's local time", async () => {
    const n = (await schedule(owner))[0].n as number;
    expect(n).toBeGreaterThanOrEqual(7);
    expect(n).toBeLessThanOrEqual(9);
    const rows = await q(owner, `select (s.starts_at at time zone 'Asia/Karachi')::time t, extract(isodow from s.starts_at at time zone 'Asia/Karachi')::int d,
      extract(epoch from s.ends_at - s.starts_at)/60 m, s.join_url, coalesce(s.join_url, b.join_url) as effective
      from class_sessions s join academy_batches b on b.id = s.batch_id where s.batch_id=$1`, [tt]);
    expect(rows).toHaveLength(n);
    for (const r of rows) { expect(r.t).toBe("17:30:00"); expect([1, 3]).toContain(r.d); expect(Number(r.m)).toBe(45); expect(r.join_url).toBeNull(); expect(r.effective).toBe("https://meet.example.com/tt"); }
  });

  it("running it again adds nothing", async () => {
    expect((await schedule(owner))[0].n).toBe(0);
  });

  it("uses the time zone it is given", async () => {
    const t2 = (await saveBatch(owner, { name: "Dubai Batch" }))[0].id;
    await q(owner, `select schedule_sessions(p_batch=>$1,p_title=>'Class',p_weekdays=>array[5],p_start_time=>'20:00',p_from=>current_date,p_weeks=>2,p_timezone=>'Asia/Dubai')`, [t2]);
    const r = (await q(owner, `select (starts_at at time zone 'UTC')::time t from class_sessions where batch_id=$1 limit 1`, [t2]))[0];
    expect(r.t).toBe("16:00:00");
  });

  it("rejects an empty day list, a bad zone, a stale start and an over-long timetable", async () => {
    const run = (days: string, extra: string) => failure(owner, `select schedule_sessions(p_batch=>$1,p_title=>'Class',p_weekdays=>${days},p_start_time=>'10:00',p_weeks=>${extra})`, [tt]);
    expect(await run("'{}'::int[]", "2")).toMatch(/at least one day/);
    expect(await run("array[9]", "2")).toMatch(/at least one day/);
    expect(await run("array[1]", "0")).toMatch(/1 to 52 weeks/);
    expect(await run("array[1,2,3,4,5,6,7]", "52")).toMatch(/more than 120/);
    expect(await failure(owner, `select schedule_sessions(p_batch=>$1,p_title=>'Class',p_weekdays=>array[1],p_start_time=>'10:00',p_weeks=>2,p_timezone=>'Mars/Olympus')`, [tt])).toMatch(/time zone/);
    expect(await failure(owner, `select schedule_sessions(p_batch=>$1,p_title=>'Class',p_weekdays=>array[1],p_start_time=>'10:00',p_weeks=>2,p_from=>current_date-90)`, [tt])).toMatch(/60 days ago/);
  });

  it("only people who run the batch can schedule", async () => {
    for (const u of [otherTeacher, feesHelper, s1, otherOwner]) expect(await failure(u, `select schedule_sessions(p_batch=>$1,p_title=>'Class',p_weekdays=>array[1],p_start_time=>'10:00',p_weeks=>1)`, [tt]), String(u)).toMatch(/Batch not found/);
  });
});

describe("attendance", () => {
  let held: string, future: string;
  beforeAll(async () => {
    held = await newSession(owner, batch, hoursFromNow(-5), { title: "Held class" });
    future = await newSession(owner, batch, hoursFromNow(72), { title: "Future class" });
  });
  const mark = (user: string | null, session: string, marks: unknown[]) => q(user, `select mark_attendance($1,$2::jsonb) n`, [session, JSON.stringify(marks)]);

  it("the assigned teacher marks it, and the class becomes held", async () => {
    expect((await mark(teacher, held, [{ student_id: s1, status: "present" }, { student_id: s2, status: "absent", note: "Ill" }]))[0].n).toBe(2);
    expect((await q(owner, `select status from class_sessions where id=$1`, [held]))[0].status).toBe("held");
  });

  it("marking again corrects the earlier entry instead of duplicating it", async () => {
    await mark(owner, held, [{ student_id: s2, status: "excused", note: "Doctor" }]);
    const rows = await q(owner, `select status, note from class_attendance where session_id=$1 and student_id=$2`, [held, s2]);
    expect(rows).toEqual([{ status: "excused", note: "Doctor" }]);
  });

  it("the sheet lists the batch with what has been recorded", async () => {
    const sheet = await q(teacher, `select * from attendance_sheet($1)`, [held]);
    expect(sheet.map((r) => [r.student_id, r.status].join(":")).sort()).toEqual([`${s1}:present`, `${s2}:excused`].sort());
  });

  it("is refused for a class that has not started, a cancelled class, a stranger to the batch and bad input", async () => {
    expect(await failure(owner, `select mark_attendance($1,$2::jsonb)`, [future, JSON.stringify([{ student_id: s1, status: "present" }])])).toMatch(/opens an hour before/);
    const cancelled = await newSession(owner, batch, hoursFromNow(-3), { status: "cancelled" });
    expect(await failure(owner, `select mark_attendance($1,$2::jsonb)`, [cancelled, JSON.stringify([{ student_id: s1, status: "present" }])])).toMatch(/cancelled/);
    expect(await failure(owner, `select mark_attendance($1,$2::jsonb)`, [held, JSON.stringify([{ student_id: s3, status: "present" }])])).toMatch(/not in this batch/);
    expect(await failure(owner, `select mark_attendance($1,$2::jsonb)`, [held, JSON.stringify([{ student_id: s1, status: "asleep" }])])).toMatch(/present, late, absent or excused/);
    expect(await failure(owner, `select mark_attendance($1,'[]'::jsonb)`, [held])).toMatch(/at least one/);
    expect(await failure(owner, `select mark_attendance($1,'{}'::jsonb)`, [held])).toMatch(/at least one/);
    expect(await failure(owner, `select mark_attendance($1,$2::jsonb)`, [held, JSON.stringify([{ student_id: s1, status: "present", note: "x".repeat(201) }])])).toMatch(/200 characters/);
  });

  it("another teacher, a fees helper, a student and a visitor cannot mark it", async () => {
    for (const u of [otherTeacher, feesHelper, s1, otherOwner]) expect(await failure(u, `select mark_attendance($1,'[]'::jsonb)`, [held]), String(u)).toMatch(/Class not found/);
    expect(await failure(null, `select mark_attendance($1,'[]'::jsonb)`, [held])).toMatch(/permission denied/);
  });

  it("a student reads only their own marks", async () => {
    expect((await q(s1, `select student_id from class_attendance`)).every((r) => r.student_id === s1)).toBe(true);
    expect(await q(s3, `select 1 from class_attendance`)).toHaveLength(0);
    expect((await q(teacher, `select 1 from class_attendance where batch_id=$1`, [batch])).length).toBeGreaterThanOrEqual(2);
    expect(await q(otherTeacher, `select 1 from class_attendance`)).toHaveLength(0);
  });

  it("the report counts present and late, drops excused, and leaves unmarked classes out", async () => {
    const second = await newSession(owner, batch, hoursFromNow(-4), { title: "Second" });
    await mark(owner, second, [{ student_id: s1, status: "late" }, { student_id: s2, status: "absent" }]);
    const third = await newSession(owner, batch, hoursFromNow(-3), { title: "Third" });
    await mark(owner, third, [{ student_id: s1, status: "absent" }, { student_id: s2, status: "present" }]);
    const rows = await q(teacher, `select * from batch_attendance_report($1)`, [batch]);
    const r1 = rows.find((r) => r.student_id === s1), r2 = rows.find((r) => r.student_id === s2);
    expect(r1).toMatchObject({ present: 2, late: 1, absent: 1, excused: 0, percent: 75 });
    expect(r2).toMatchObject({ present: 1, late: 0, absent: 1, excused: 1, percent: 50 });
    expect(r1.held).toBeGreaterThanOrEqual(3);
    for (const u of [otherTeacher, feesHelper, s1]) expect(await failure(u, `select * from batch_attendance_report($1)`, [batch]), String(u)).toMatch(/Batch not found/);
  });

  it("a student sees their own summary and a next class", async () => {
    const rows = await q(s1, `select * from my_attendance($1)`, [academy]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ batch_name: "Sarf Evening", present: 2, late: 1, absent: 1, percent: 75 });
    expect(rows[0].next_class).toBeTruthy();
    expect(await q(s3, `select * from my_attendance($1)`, [academy])).toHaveLength(0);
    expect(await q(otherOwner, `select * from my_attendance($1)`, [academy])).toHaveLength(0);
    expect(await failure(null, `select * from my_attendance($1)`, [academy])).toMatch(/permission denied/);
  });

  it("a student who left the batch loses sight of it", async () => {
    await q(owner, `select remove_batch_student($1,$2)`, [batch, s2]);
    expect(await q(s2, `select 1 from academy_batches where id=$1`, [batch])).toHaveLength(0);
    expect(await q(s2, `select 1 from class_sessions where batch_id=$1`, [batch])).toHaveLength(0);
    expect((await q(owner, `select 1 from class_attendance where student_id=$1`, [s2])).length).toBeGreaterThan(0);
  });

  it("a suspended student sees nothing until reinstated", async () => {
    await db.query(`update memberships set status='suspended' where user_id=$1 and academy_id=$2`, [s1, academy]);
    expect(await q(s1, `select 1 from academy_batches where id=$1`, [batch])).toHaveLength(0);
    expect(await q(s1, `select * from my_attendance($1)`, [academy])).toHaveLength(0);
    await db.query(`update memberships set status='active' where user_id=$1 and academy_id=$2`, [s1, academy]);
    expect(await q(s1, `select 1 from academy_batches where id=$1`, [batch])).toHaveLength(1);
  });
});
