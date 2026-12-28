import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

let db: Db;
let owner: string, fullAdmin: string, limitedAdmin: string, teacher: string, otherOwner: string, platform: string;
let s1: string, s2: string, s3: string, s4: string, s5: string, s6: string, s7: string, outsider: string;
let academy: string, other: string, course: string;
let batchA: string, batchB: string, batchC: string;

type Week = { week: string; students: number; enrolments: number; applications: number; questions: number; marked: number; present: number };
type Insights = {
  today: string; students_now: number; weeks: Week[];
  applications: { received: number; waiting: number; contacted: number; approved: number; rejected: number; withdrawn: number; median_hours: number | null };
  waiting: { applications: number; questions: number };
  batches: { id: string; name: string; course: string | null; status: string; students: number; classes: number; marked: number; present: number; rate: number }[];
  check_in: { student_id: string; name: string; batch: string; absent: number; of: number; overdue_paisa: number }[];
  fees: { collected_30d: number; collected_prev_30d: number; overdue_paisa: number; overdue_fees: number; overdue_students: number };
  reviews: { count: number; average: number | null };
};

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const msg = (p: Promise<unknown>) => p.then(() => "ok", (e: Error) => e.message);
const insights = async (user: string | null, who = academy, weeks?: number) =>
  (await q(user, weeks === undefined ? `select academy_insights($1) r` : `select academy_insights($1, $2) r`, weeks === undefined ? [who] : [who, weeks]))[0].r as Insights;

/** A class session `daysAgo` days ago at 10:00 Pakistan time. */
const session = async (batch: string, acad: string, daysAgo: number) =>
  (await su(
    `insert into class_sessions (academy_id,batch_id,title,starts_at,ends_at,status)
     values ($1,$2,'Class',((local_today() - $3::int)::timestamp + interval '10 hours') at time zone 'Asia/Karachi',((local_today() - $3::int)::timestamp + interval '11 hours') at time zone 'Asia/Karachi','held') returning id`,
    [acad, batch, daysAgo],
  ))[0].id as string;
const mark = (sess: string, batch: string, acad: string, student: string, status: string) =>
  su(`insert into class_attendance (session_id,student_id,batch_id,academy_id,status) values ($1,$2,$3,$4,$5)`, [sess, student, batch, acad, status]);
/** One class on each of `days`; `marks` maps a student to what they were marked on each of those days, in the same order. */
const classes = async (batch: string, acad: string, days: number[], marks: Record<string, string[]>) => {
  for (let i = 0; i < days.length; i++) {
    const sess = await session(batch, acad, days[i]);
    for (const [student, list] of Object.entries(marks)) if (list[i]) await mark(sess, batch, acad, student, list[i]);
  }
};
const fee = async (student: string, title: string, amount: number, dueDaysFromToday: number, cancelled = false) =>
  (await su(
    `insert into student_fees (academy_id,charge_id,student_id,title,amount_paisa,due_on,cancelled_at) values ($1,gen_random_uuid(),$2,$3,$4,local_today() + $5::int,${cancelled ? "now()" : "null"}) returning id`,
    [academy, student, title, amount, dueDaysFromToday],
  ))[0].id as string;
let receipt = 0;
const pay = (feeId: string, student: string, amount: number, paidDaysAgo: number, status = "approved") =>
  su(
    `insert into fee_payments (academy_id,fee_id,student_id,amount_paisa,method,paid_on,status,source,receipt_no) values ($1,$2,$3,$4,'cash',local_today() - $5::int,$6,'academy',$7)`,
    [academy, feeId, student, amount, paidDaysAgo, status, status === "approved" ? `T-${++receipt}` : null],
  );

beforeAll(async () => {
  db = await createDb();
  [owner, fullAdmin, limitedAdmin, teacher, otherOwner, platform, s1, s2, s3, s4, s5, s6, s7, outsider] = await Promise.all(
    ["owner", "fullAdmin", "limitedAdmin", "teacher", "otherOwner", "platform", "s1", "s2", "s3", "s4", "s5", "s6", "s7", "outsider"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Insight Academy','insight-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Academy','other-academy') r`))[0].r;
  await db.exec(`update academies set status='active'`);
  await db.query(`insert into platform_admins (user_id) values ($1)`, [platform]);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values
       ($1,$2,'academy_admin',null), ($1,$3,'academy_admin',array['classes','fees']), ($1,$4,'instructor',null),
       ($1,$5,'student',null), ($1,$6,'student',null), ($1,$7,'student',null), ($1,$8,'student',null), ($1,$9,'student',null), ($1,$10,'student',null),
       ($11,$12,'student',null)`,
    [academy, fullAdmin, limitedAdmin, teacher, s1, s2, s3, s4, s5, s6, other, outsider],
  );
  // One student who joined 30 days ago.
  await db.query(`insert into memberships (academy_id,user_id,role,created_at) values ($1,$2,'student', now() - interval '30 days')`, [academy, s7]);
  course = (await su(`insert into courses (academy_id,slug,title,created_by) values ($1,'hifz','Hifz Class',$2) returning id`, [academy, owner]))[0].id;
  const otherCourse = (await su(`insert into courses (academy_id,slug,title,created_by) values ($1,'other','Other',$2) returning id`, [other, otherOwner]))[0].id;
  await db.query(`insert into enrollments (course_id,user_id,enrolled_at) values ($1,$2,now()), ($1,$3,now()), ($1,$4,now() - interval '20 days'), ($5,$6,now())`, [course, s1, s2, s3, otherCourse, outsider]);

  const mk = async (acad: string, name: string, status: string, students: string[], courseId: string | null = null) => {
    const id = (await su(`insert into academy_batches (academy_id,course_id,name,status) values ($1,$2,$3,$4) returning id`, [acad, courseId, name, status]))[0].id as string;
    for (const s of students) await db.query(`insert into batch_students (batch_id,student_id,academy_id,status) values ($1,$2,$3,'active')`, [id, s, acad]);
    return id;
  };
  batchA = await mk(academy, "Morning Hifz", "running", [s1, s2, s3, s5], course);
  batchB = await mk(academy, "Evening Nahw", "open", [s4]);
  batchC = await mk(academy, "Old Class", "archived", [s6]);
  await db.query(`update batch_students set status='left', left_at=now() where batch_id=$1 and student_id=$2`, [batchA, s5]);

  // Newest first: s1 missed the last three, s2 two, s3 two (one more is excused), s5 left the batch.
  await classes(batchA, academy, [1, 3, 5, 8, 10, 12], {
    [s1]: ["absent", "absent", "absent", "present", "present", "present"],
    [s2]: ["absent", "absent", "present", "present", "late", "present"],
    [s3]: ["absent", "excused", "absent", "present", "present", "present"],
    [s5]: ["absent", "absent", "absent"],
  });
  await classes(batchB, academy, [2, 4, 6], { [s4]: ["absent", "absent", "absent"] });
  await classes(batchC, academy, [4], { [s6]: ["present"] });
  await classes(batchC, academy, [60], { [s6]: ["absent"] });
  await classes(batchC, academy, [61], { [s6]: ["absent"] });
  await classes(batchC, academy, [62], { [s6]: ["absent"] });

  // Another academy with its own numbers: none of this may show up.
  const ob = await mk(other, "Other Batch", "running", [outsider]);
  await classes(ob, other, [1, 2, 3], { [outsider]: ["absent", "absent", "absent"] });
  await db.query(`insert into admissions (academy_id,user_id,full_name,phone,status) values ($1,$2,'Out Sider','03001234567','new')`, [other, outsider]);
  await db.query(`insert into enquiries (academy_id,full_name,phone,message) values ($1,'Visitor','03001234567','How much is it?')`, [other]);
  await db.query(`insert into academy_reviews (academy_id,student_id,rating,body) values ($1,$2,1,'Not for me at all, sorry')`, [other, outsider]);
  await db.query(`insert into student_fees (academy_id,charge_id,student_id,title,amount_paisa,due_on) values ($1,gen_random_uuid(),$2,'Other fee',99900,local_today() - 9)`, [other, outsider]);

  // Applications: three waiting or being followed (distinct people), then decisions. Decisions took 10, 30 and 50 hours.
  const adm = (user: string, status: string, ago: string, decidedAfter: string | null) =>
    db.query(`insert into admissions (academy_id,user_id,full_name,phone,status,created_at,decided_at) values ($1,$2,'Applicant','03001234567',$3, now() - $4::interval, ${decidedAfter ? "now() - $4::interval + $5::interval" : "null"})`,
      decidedAfter ? [academy, user, status, ago, decidedAfter] : [academy, user, status, ago]);
  await adm(s1, "new", "5 days", null);
  await adm(s2, "new", "1 day", null);
  await adm(s3, "contacted", "2 days", null);
  await adm(s4, "approved", "10 days", "10 hours");
  await adm(s4, "approved", "20 days", "30 hours");
  await adm(s4, "rejected", "30 days", "50 hours");
  await adm(s4, "withdrawn", "15 days", "5 hours");
  await adm(s4, "approved", "100 days", "10 hours"); // older than the 90 days looked at

  await db.query(`insert into enquiries (academy_id,full_name,phone,message,created_at) values ($1,'Visitor A','03001234567','Is there a Saturday class?', now() - interval '5 days'), ($1,'Visitor B','03001234567','What is the fee?', now() - interval '1 day')`, [academy]);
  await db.query(`insert into enquiries (academy_id,full_name,phone,message,status,handled_at,created_at) values ($1,'Visitor C','03001234567','Do you teach Tajweed?','handled', now(), now() - interval '9 days')`, [academy]);

  // Fees. s4: Rs 600 due 10 days ago, Rs 100 paid 2 days ago. s1: Rs 300 due 5 days ago, a payment still waiting for approval. s2: a fee due in future.
  // s2 also paid Rs 200 forty days ago. s3's overdue fee is cancelled.
  const f4 = await fee(s4, "Tuition", 60000, -10);
  await pay(f4, s4, 10000, 2);
  await fee(s4, "Next month", 60000, 20);
  const f1 = await fee(s1, "Tuition", 30000, -5);
  await pay(f1, s1, 30000, 0, "pending");
  await fee(s2, "Tuition", 30000, 15);
  const f2 = await fee(s2, "Old tuition", 20000, -45);
  await pay(f2, s2, 20000, 40);
  await fee(s3, "Cancelled", 50000, -9, true);

  await db.query(`insert into academy_reviews (academy_id,student_id,rating,body) values ($1,$2,5,'Very good teachers, thank you'), ($1,$3,4,'Good, but the time is early')`, [academy, s1, s2]);
  await db.query(`insert into academy_reviews (academy_id,student_id,rating,body,hidden,hidden_reason) values ($1,$2,1,'Rude words go here for the test',true,'Abusive language')`, [academy, s3]);
}, 120000);

describe("who may open the insights", () => {
  it("the owner, a full administrator and the platform team can", async () => {
    for (const u of [owner, fullAdmin, platform]) expect(await msg(insights(u)), String(u)).toBe("ok");
  });

  it("a limited helper, a teacher, a student, another academy's owner and a visitor cannot", async () => {
    for (const u of [limitedAdmin, teacher, s1, otherOwner]) expect(await msg(insights(u)), String(u)).toMatch(/Not allowed/);
    expect(await msg(insights(null))).toMatch(/permission denied/);
  });

  it("says so when the academy does not exist", async () => {
    expect(await msg(insights(platform, "00000000-0000-4000-8000-000000000000"))).toMatch(/Academy not found/);
  });

  it("is found by the check query in the migration docs", async () => {
    const r = await db.query<{ m44_functions: number }>(`select (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'academy_insights')::int as m44_functions`);
    expect(r.rows[0].m44_functions).toBe(1);
  });
});

describe("the weekly numbers", () => {
  it("gives twelve weeks by default, oldest first, ending with this week's Monday", async () => {
    const r = await insights(owner);
    expect(r.weeks).toHaveLength(12);
    const monday = (await su(`select date_trunc('week', local_today()::timestamp)::date::text d`))[0].d;
    expect(r.weeks[11].week).toBe(monday);
    for (let i = 1; i < r.weeks.length; i++) {
      const gap = (new Date(r.weeks[i].week).getTime() - new Date(r.weeks[i - 1].week).getTime()) / 86400000;
      expect(gap).toBe(7);
    }
    expect(r.today).toBe((await su(`select local_today()::text d`))[0].d);
  });

  it("keeps the number of weeks between 4 and 26", async () => {
    expect((await insights(owner, academy, 1)).weeks).toHaveLength(4);
    expect((await insights(owner, academy, 100)).weeks).toHaveLength(26);
    expect((await insights(owner, academy, 8)).weeks).toHaveLength(8);
  });

  it("counts new students, enrolments, applications and questions of this academy only", async () => {
    const r = await insights(owner);
    const sum = (k: keyof Week) => r.weeks.reduce((n, w) => n + Number(w[k]), 0);
    expect(r.students_now).toBe(7);
    expect(sum("students")).toBe(7);
    expect(r.weeks[11].students).toBe(6); // the seventh joined thirty days ago
    expect(sum("enrolments")).toBe(3);
    expect(r.weeks[11].enrolments).toBe(2);
    expect(sum("applications")).toBe(7); // the one from 100 days ago is outside twelve weeks
    expect(sum("questions")).toBe(3);
  });

  it("counts attendance marks, leaves out excused ones, and counts late as present", async () => {
    const r = await insights(owner);
    const sum = (k: keyof Week) => r.weeks.reduce((n, w) => n + Number(w[k]), 0);
    // Batch A 20 (s3's excused mark left out), batch B 3, old class 1 + 3, so 27; present: A 10, old class 1.
    expect(sum("marked")).toBe(27);
    expect(sum("present")).toBe(11);
  });
});

describe("applications and questions", () => {
  it("shows what became of the last 90 days of applications and how long a decision took", async () => {
    const a = (await insights(owner)).applications;
    expect(a).toMatchObject({ received: 7, waiting: 2, contacted: 1, approved: 2, rejected: 1, withdrawn: 1 });
    expect(Number(a.median_hours)).toBe(30); // 10, 30 and 50 hours; the withdrawn one is not a decision by the academy
  });

  it("has no median when nothing was decided", async () => {
    expect((await insights(otherOwner, other)).applications.median_hours).toBeNull();
  });

  it("counts what has waited more than three days for a reply", async () => {
    const w = (await insights(owner)).waiting;
    expect(w).toEqual({ applications: 1, questions: 1 });
  });
});

describe("classes", () => {
  it("lists the batches of the last eight weeks, the lowest attendance first, without archived ones", async () => {
    const b = (await insights(owner)).batches;
    expect(b.map((x) => x.name)).toEqual(["Evening Nahw", "Morning Hifz"]);
    expect(b[0]).toMatchObject({ classes: 3, marked: 3, present: 0, rate: 0, students: 1 });
    expect(b[1]).toMatchObject({ classes: 6, marked: 20, present: 10, rate: 50, students: 3, course: "Hifz Class" });
  });

  it("names students who missed three of their last five classes, with what they owe", async () => {
    const c = (await insights(owner)).check_in;
    expect(c.map((x) => x.student_id).sort()).toEqual([s1, s4].sort());
    const one = c.find((x) => x.student_id === s1)!;
    expect(one).toMatchObject({ batch: "Morning Hifz", absent: 3, of: 5, overdue_paisa: 30000 });
    const four = c.find((x) => x.student_id === s4)!;
    expect(four).toMatchObject({ batch: "Evening Nahw", absent: 3, of: 3, overdue_paisa: 50000 });
  });

  it("does not name a student who left the batch, missed fewer, was excused, or whose misses are older than eight weeks", async () => {
    const ids = (await insights(owner)).check_in.map((x) => x.student_id);
    for (const s of [s2, s3, s5, s6]) expect(ids).not.toContain(s);
  });

  it("uses the student's name from the profile", async () => {
    await su(`update profiles set full_name='Bilal Ahmed' where id=$1`, [s1]);
    expect((await insights(owner)).check_in.find((x) => x.student_id === s1)!.name).toBe("Bilal Ahmed");
  });
});

describe("fees and reviews", () => {
  it("compares what came in over 30 days with the 30 before, and counts what is overdue", async () => {
    const f = (await insights(owner)).fees;
    expect(Number(f.collected_30d)).toBe(10000);      // the waiting payment is not counted
    expect(Number(f.collected_prev_30d)).toBe(20000);
    expect(Number(f.overdue_paisa)).toBe(80000);      // Rs 500 left on s4's tuition, Rs 300 on s1's; the cancelled fee is ignored
    expect(Number(f.overdue_fees)).toBe(2);
    expect(Number(f.overdue_students)).toBe(2);
  });

  it("averages the reviews that are shown and leaves hidden ones out", async () => {
    expect((await insights(owner)).reviews).toEqual({ count: 2, average: 4.5 });
    expect((await insights(otherOwner, other)).reviews).toEqual({ count: 1, average: 1 });
  });
});

describe("an academy with nothing yet", () => {
  it("returns zeros and empty lists, not errors", async () => {
    const fresh = await newUser(db, "fresh");
    const id = (await q(fresh, `select register_academy('Fresh Academy','fresh-academy') r`))[0].r as string;
    const r = await insights(fresh, id);
    expect(r.weeks).toHaveLength(12);
    expect(r.weeks.every((w) => w.marked === 0 && w.applications === 0)).toBe(true);
    expect(r.batches).toEqual([]);
    expect(r.check_in).toEqual([]);
    expect(r.applications).toMatchObject({ received: 0, waiting: 0 });
    expect(r.applications.median_hours).toBeNull();
    expect(r.reviews).toEqual({ count: 0, average: null });
    expect(Number(r.fees.overdue_paisa)).toBe(0);
  });
});
