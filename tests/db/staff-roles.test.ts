import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 36: the older features (students, admissions, announcements, dashboard numbers, activity, invitations) now honour the
// limited-helper permissions from migration 31, and academies can import their students from a spreadsheet.

let db: Db;
let owner: string, fullAdmin: string, accountant: string, assistant: string, studentsOnly: string, announcer: string, teacher: string, otherOwner: string;
let s1: string, s2: string, applicant: string, outsider: string, pausedStudent: string;
let academy: string, other: string, course: string, otherCourse: string, batch: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const SCOPES = ["students", "admissions", "classes", "fees", "announcements"];
const userWithEmail = async (email: string, confirmed = true): Promise<string> =>
  (await su(`insert into auth.users (email, raw_user_meta_data, email_confirmed_at) values ($1,'{}'::jsonb,${confirmed ? "now()" : "null"}) returning id`, [email]))[0].id;

beforeAll(async () => {
  db = await createDb();
  [owner, fullAdmin, accountant, assistant, studentsOnly, announcer, teacher, otherOwner, s1, s2, applicant, outsider, pausedStudent] = await Promise.all(
    ["owner", "fullAdmin", "accountant", "assistant", "studentsOnly", "announcer", "teacher", "otherOwner", "s1", "s2", "applicant", "outsider", "paused"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Roles Academy','roles-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Academy','other-academy') r`))[0].r;
  await db.exec(`update academies set status='active'`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes,staff_title) values
       ($1,$2,'academy_admin',null,null), ($1,$3,'academy_admin',array['fees'],'Accountant'),
       ($1,$4,'academy_admin',array['admissions','students','classes'],'Assistant'), ($1,$5,'academy_admin',array['students'],null),
       ($1,$6,'academy_admin',array['announcements'],null), ($1,$7,'instructor',null,null),
       ($1,$8,'student',null,null), ($1,$9,'student',null,null)`,
    [academy, fullAdmin, accountant, assistant, studentsOnly, announcer, teacher, s1, s2],
  );
  await db.query(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student','suspended')`, [academy, pausedStudent]);
  course = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'sarf','Sarf Basics',$2) returning id`, [academy, owner]))[0].id;
  const unit = (await su(`insert into course_modules (course_id,title,position) values ($1,'Unit 1',1) returning id`, [course]))[0].id;
  await su(`insert into lessons (course_id,module_id,title,position,is_preview) values ($1,$2,'Lesson 1',1,true)`, [course, unit]);
  await su(`update courses set status='published', published_at=now() where id=$1`, [course]);
  otherCourse = (await q(otherOwner, `insert into courses (academy_id,slug,title,created_by) values ($1,'nahw','Nahw',$2) returning id`, [other, otherOwner]))[0].id;
  batch = (await q(owner, `select save_batch(p_academy=>$1,p_name=>'Morning') id`, [academy]))[0].id;
});

describe("has_staff_access", () => {
  it("is true for the owner and for every administrator, however limited", async () => {
    for (const u of [owner, fullAdmin, accountant, assistant, studentsOnly, announcer]) {
      expect((await q(u, `select has_staff_access($1) ok`, [academy]))[0].ok, String(u)).toBe(true);
    }
  });
  it("is false for teachers, students, a suspended student, another academy's owner and visitors", async () => {
    for (const u of [teacher, s1, pausedStudent, otherOwner, outsider]) {
      expect((await q(u, `select has_staff_access($1) ok`, [academy]))[0].ok, String(u)).toBe(false);
    }
    expect((await q(null, `select has_staff_access($1) ok`, [academy]))[0].ok).toBe(false);
  });
});

describe("students", () => {
  it("the owner, a full admin and a helper with the students permission can read the roster", async () => {
    for (const u of [owner, fullAdmin, assistant, studentsOnly]) {
      expect((await q(u, `select user_id from academy_students($1)`, [academy])).length, String(u)).toBeGreaterThanOrEqual(3);
    }
  });
  it("an accountant, an announcements helper, a teacher, a student and another owner cannot", async () => {
    for (const u of [accountant, announcer, teacher, s1, otherOwner]) {
      expect(await failure(u, `select * from academy_students($1)`, [academy]), String(u)).toMatch(/Not allowed/);
    }
  });
  it("suspending and reinstating is for the students permission, and is audited", async () => {
    for (const u of [accountant, announcer, teacher, s1, otherOwner]) {
      expect(await failure(u, `select set_student_status($1,$2,'suspended')`, [academy, s2]), String(u)).toMatch(/Not allowed/);
    }
    expect(await failure(assistant, `select set_student_status($1,$2,'suspended')`, [academy, s2])).toBeNull();
    expect((await su(`select status from memberships where academy_id=$1 and user_id=$2`, [academy, s2]))[0].status).toBe("suspended");
    expect(await failure(studentsOnly, `select set_student_status($1,$2,'active')`, [academy, s2])).toBeNull();
    const log = await su(`select action from audit_logs where academy_id=$1 and actor_id=$2 and action like 'student.%' order by created_at`, [academy, assistant]);
    expect(log.map((r) => r.action)).toEqual(["student.suspended"]);
    expect(await failure(assistant, `select set_student_status($1,$2,'active')`, [academy, outsider])).toMatch(/Student not found/);
  });
});

describe("admissions", () => {
  let application: string;
  it("an applicant applies and sees their own application", async () => {
    application = (await q(applicant, `select submit_admission($1,$2,'Ali Khan','0300 1234567','Please enrol me') id`, [academy, course]))[0].id;
    expect(await q(applicant, `select id from admissions where id=$1`, [application])).toHaveLength(1);
  });
  it("helpers with the admissions permission read applications; everyone else on the team does not", async () => {
    for (const u of [owner, fullAdmin, assistant]) expect(await q(u, `select id from admissions where id=$1`, [application]), String(u)).toHaveLength(1);
    for (const u of [accountant, studentsOnly, announcer, teacher, s1, otherOwner]) expect(await q(u, `select id from admissions where id=$1`, [application]), String(u)).toHaveLength(0);
  });
  it("only the admissions permission decides", async () => {
    for (const u of [accountant, studentsOnly, announcer, teacher, s1, otherOwner]) {
      expect(await failure(u, `select decide_admission($1,'approved')`, [application]), String(u)).toMatch(/Application not found/);
    }
    expect(await failure(assistant, `select decide_admission($1,'approved','Welcome')`, [application])).toBeNull();
    expect((await su(`select role,status from memberships where academy_id=$1 and user_id=$2`, [academy, applicant]))[0]).toMatchObject({ role: "student", status: "active" });
    expect(await su(`select 1 from enrollments where course_id=$1 and user_id=$2 and status='active'`, [course, applicant])).toHaveLength(1);
    expect(await failure(assistant, `select decide_admission($1,'rejected')`, [application])).toMatch(/already been closed/);
  });
});

describe("announcements", () => {
  const post = (u: string, course_id: string | null, title: string) =>
    q(u, `insert into academy_announcements (academy_id,course_id,title,body,created_by) values ($1,$2,$3,'Body text here',$4) returning id`, [academy, course_id, title, u]);
  let announcement: string;

  it("the announcements permission writes to the whole academy; an accountant and a teacher cannot", async () => {
    announcement = (await post(announcer, null, "Eid holidays"))[0].id;
    expect(typeof announcement).toBe("string");
    expect(await failure(accountant, `insert into academy_announcements (academy_id,title,body,created_by) values ($1,'Nope','Body text here',$2)`, [academy, accountant])).toMatch(/row-level security|owner or an admin/);
    expect(await failure(teacher, `insert into academy_announcements (academy_id,title,body,created_by) values ($1,'Nope','Body text here',$2)`, [academy, teacher])).toMatch(/owner or an admin/);
    expect(await failure(owner, `insert into academy_announcements (academy_id,title,body,created_by) values ($1,'Fine','Body text here',$2)`, [academy, owner])).toBeNull();
  });
  it("a helper may also announce to one course", async () => {
    expect((await post(announcer, course, "Sarf test"))).toHaveLength(1);
  });
  it("it can be changed or removed by its author or by the announcements permission, not by a teacher or accountant", async () => {
    expect(await q(accountant, `update academy_announcements set title='Hijacked' where id=$1 returning id`, [announcement])).toHaveLength(0);
    expect(await q(teacher, `update academy_announcements set title='Hijacked' where id=$1 returning id`, [announcement])).toHaveLength(0);
    expect(await q(owner, `update academy_announcements set pinned=true where id=$1 returning id`, [announcement])).toHaveLength(1);
    const mine = (await post(owner, null, "Owner note"))[0].id;
    expect(await q(announcer, `delete from academy_announcements where id=$1 returning id`, [mine])).toHaveLength(1);
  });
  it("students and the announcements helper read the academy-wide ones", async () => {
    expect((await q(s1, `select title from academy_announcements where course_id is null order by title`)).map((r) => r.title)).toContain("Eid holidays");
    expect((await q(announcer, `select title from academy_announcements where course_id is null`)).map((r) => r.title)).toContain("Eid holidays");
  });
});

describe("dashboard numbers and activity", () => {
  it("any helper sees the counts; teachers too; students and outsiders do not", async () => {
    for (const u of [owner, fullAdmin, accountant, assistant, studentsOnly, announcer, teacher]) {
      expect((await q(u, `select academy_overview($1) o`, [academy]))[0].o.students, String(u)).toBeGreaterThanOrEqual(2);
    }
    for (const u of [s1, otherOwner, outsider]) expect(await failure(u, `select academy_overview($1)`, [academy]), String(u)).toMatch(/Not allowed/);
  });

  it("the feed shows each helper only what their permissions cover", async () => {
    await su(`insert into enrollments (course_id,user_id) values ($1,$2) on conflict do nothing`, [course, s1]);
    const kinds = async (u: string) => [...new Set((await q(u, `select kind from academy_activity($1,100)`, [academy])).map((r) => r.kind))].sort();
    const full = await kinds(owner);
    expect(full).toEqual(expect.arrayContaining(["admission", "enrolled", "joined"]));
    expect(await kinds(fullAdmin)).toEqual(full);
    const assistantKinds = await kinds(assistant);
    expect(assistantKinds).toEqual(expect.arrayContaining(["admission", "enrolled", "joined"]));
    const studentsKinds = await kinds(studentsOnly);
    expect(studentsKinds).toEqual(expect.arrayContaining(["enrolled", "joined"]));
    expect(studentsKinds).not.toContain("admission");
    for (const k of ["admission", "enrolled", "joined", "certificate", "invoice"]) expect(await kinds(accountant), `accountant ${k}`).not.toContain(k);
    expect(await kinds(announcer)).not.toContain("joined");
  });

  it("is not for students, teachers or the platform-wide view", async () => {
    for (const u of [s1, teacher, otherOwner]) expect(await failure(u, `select * from academy_activity($1,10)`, [academy]), String(u)).toMatch(/Not allowed/);
    expect(await failure(owner, `select * from academy_activity(null,10)`)).toMatch(/Not allowed/);
  });
});

describe("the team list and invitations", () => {
  it("lists what each helper may do, to the owner and full admins only", async () => {
    const rows = await q(owner, `select user_id, role, scopes, staff_title from academy_team($1)`, [academy]);
    const mine = (id: string) => rows.find((r) => r.user_id === id);
    expect(mine(accountant)).toMatchObject({ role: "academy_admin", scopes: ["fees"], staff_title: "Accountant" });
    expect(mine(fullAdmin)).toMatchObject({ scopes: null });
    expect((await q(fullAdmin, `select user_id from academy_team($1)`, [academy])).length).toBe(rows.length);
    for (const u of [accountant, assistant, teacher, s1]) expect(await failure(u, `select * from academy_team($1)`, [academy]), String(u)).toMatch(/Not allowed/);
  });

  const invite = (u: string, email: string, role: string, scopes: string[] | null = null, title: string | null = null) =>
    q(u, `select invite_to_academy($1,$2,$3::membership_role,$4::text[],$5) token`, [academy, email, role, scopes, title]);

  it("a helper invitation carries the permissions and title through to the membership", async () => {
    const token = (await invite(owner, "bursar@example.test", "academy_admin", ["fees", "students"], "Bursar"))[0].token as string;
    const invited = await userWithEmail("bursar@example.test");
    expect((await q(invited, `select accept_invite($1) id`, [token]))[0].id).toBe(academy);
    expect((await su(`select scopes, staff_title, status from memberships where academy_id=$1 and user_id=$2 and role='academy_admin'`, [academy, invited]))[0])
      .toEqual({ scopes: ["fees", "students"], staff_title: "Bursar", status: "active" });
    expect((await q(invited, `select has_scope($1,'fees') f, has_scope($1,'admissions') a`, [academy]))[0]).toEqual({ f: true, a: false });
    const access = (await q(invited, `select my_academy_access($1) a`, [academy]))[0].a;
    expect(access).toMatchObject({ full: false, scopes: ["fees", "students"], title: "Bursar" });
  });

  it("a full administrator may invite teachers and limited helpers, but only the owner makes another full administrator", async () => {
    expect((await invite(fullAdmin, "teach@example.test", "instructor"))[0].token).toBeTruthy();
    expect((await invite(fullAdmin, "limited@example.test", "academy_admin", ["fees"]))[0].token).toBeTruthy();
    expect(await failure(fullAdmin, `select invite_to_academy($1,'boss@example.test','academy_admin')`, [academy])).toMatch(/Not allowed/);
    expect((await invite(owner, "boss@example.test", "academy_admin"))[0].token).toBeTruthy();
  });

  it("a helper, a teacher and a student cannot invite", async () => {
    for (const u of [accountant, teacher, s1, otherOwner]) {
      expect(await failure(u, `select invite_to_academy($1,'x@example.test','instructor')`, [academy]), String(u)).toMatch(/Not allowed/);
    }
  });

  it("checks what is asked for", async () => {
    expect(await failure(owner, `select invite_to_academy($1,'t1@example.test','instructor',array['fees'],null)`, [academy])).toMatch(/teacher does not get/);
    expect(await failure(owner, `select invite_to_academy($1,'t2@example.test','academy_admin','{}'::text[],null)`, [academy])).toMatch(/Choose what this person may do/);
    expect(await failure(owner, `select invite_to_academy($1,'t3@example.test','academy_admin',array['billing'],null)`, [academy])).toMatch(/Choose what this person may do/);
    expect(await failure(owner, `select invite_to_academy($1,'t4@example.test','academy_admin',array['fees'],'A')`, [academy])).toMatch(/between 2 and 40/);
    expect(await failure(owner, `select invite_to_academy($1,'not-an-email','academy_admin',array['fees'],null)`, [academy])).toMatch(/valid email/);
    expect(await failure(owner, `select invite_to_academy($1,'t5@example.test','student')`, [academy])).toMatch(/teacher or an admin/);
  });

  it("the three-argument call from before still works", async () => {
    expect((await q(owner, `select invite_to_academy($1,'old@example.test','instructor') t`, [academy]))[0].t).toBeTruthy();
  });

  it("the invitation stores the permissions and lists them to the team", async () => {
    const rows = await q(owner, `select email, scopes, staff_title from academy_invites where academy_id=$1 and status='accepted'`, [academy]);
    expect(rows).toEqual([{ email: "bursar@example.test", scopes: ["fees", "students"], staff_title: "Bursar" }]);
  });
});

describe("changing what a helper may do", () => {
  it("only the owner can", async () => {
    for (const u of [fullAdmin, accountant, assistant, teacher, s1, otherOwner]) {
      expect(await failure(u, `select set_staff_access($1,$2,array['fees','students'],'Accountant')`, [academy, accountant]), String(u)).toMatch(/Only the owner/);
    }
    expect(await failure(owner, `select set_staff_access($1,$2,array['fees','students'],'Senior accountant')`, [academy, accountant])).toBeNull();
    expect((await su(`select scopes, staff_title from memberships where academy_id=$1 and user_id=$2`, [academy, accountant]))[0])
      .toEqual({ scopes: ["fees", "students"], staff_title: "Senior accountant" });
    expect((await q(accountant, `select has_scope($1,'students') s`, [academy]))[0].s).toBe(true);
  });
  it("makes a helper a full administrator again with null, and back", async () => {
    expect(await failure(owner, `select set_staff_access($1,$2,null,null)`, [academy, announcer])).toBeNull();
    expect((await q(announcer, `select has_scope($1,'fees') f`, [academy]))[0].f).toBe(true);
    expect(await failure(owner, `select set_staff_access($1,$2,array['announcements'],null)`, [academy, announcer])).toBeNull();
    expect((await q(announcer, `select has_scope($1,'fees') f`, [academy]))[0].f).toBe(false);
  });
  it("checks the input and the person", async () => {
    expect(await failure(owner, `select set_staff_access($1,$2,'{}'::text[],null)`, [academy, accountant])).toMatch(/Choose what this person may do/);
    expect(await failure(owner, `select set_staff_access($1,$2,array['billing'],null)`, [academy, accountant])).toMatch(/Choose what this person may do/);
    expect(await failure(owner, `select set_staff_access($1,$2,array['fees'],'x')`, [academy, accountant])).toMatch(/between 2 and 40/);
    expect(await failure(owner, `select set_staff_access($1,$2,array['fees'],null)`, [academy, teacher])).toMatch(/Team member not found/);
    expect(await failure(owner, `select set_staff_access($1,$2,array['fees'],null)`, [academy, s1])).toMatch(/Team member not found/);
    expect(await failure(null, `select set_staff_access($1,$2,array['fees'],null)`, [academy, accountant])).toMatch(/permission denied/);
    expect((await su(`select count(*)::int n from audit_logs where action='staff.access_changed' and academy_id=$1`, [academy]))[0].n).toBe(3);
  });
});

describe("importing students", () => {
  let known: string, unconfirmed: string, waitingBatch: string;
  const rows = (...r: Array<Record<string, string>>) => JSON.stringify(r);
  const run = (u: string | null, list: string, c: string | null = null, b: string | null = null, a = academy) =>
    q(u, `select import_students($1,$2::jsonb,$3,$4) r`, [a, list, c, b]).then((x) => x[0].r as { rows: number; joined: number; waiting: number; skipped: number; problems: Array<{ row: number; email: string; reason: string }> });

  beforeAll(async () => {
    known = await userWithEmail("known.student@example.test");
    unconfirmed = await userWithEmail("unconfirmed@example.test", false);
    waitingBatch = (await q(owner, `select save_batch(p_academy=>$1,p_name=>'Tiny',p_capacity=>1) id`, [academy]))[0].id;
  });

  it("is for the students permission", async () => {
    const list = rows({ name: "Zed", email: "zed@example.test" });
    // the accountant was given the students permission in the test above, so it is not in this list
    for (const u of [announcer, teacher, s1, otherOwner]) {
      expect(await failure(u, `select import_students($1,$2::jsonb)`, [academy, list]), String(u)).toMatch(/Not allowed/);
    }
    expect(await failure(null, `select import_students($1,$2::jsonb)`, [academy, list])).toMatch(/permission denied/);
    expect(await failure(studentsOnly, `select import_students($1,$2::jsonb)`, [academy, rows({ email: "ok.one@example.test" })])).toBeNull();
  });

  it("adds people with a confirmed account straight away and keeps the rest waiting", async () => {
    const r = await run(assistant, rows(
      { name: "Known Student", email: "Known.Student@Example.test", phone: "0300 1234567" },
      { name: "New Person", email: "new.person@example.test" },
      { email: "unconfirmed@example.test" },
    ), course);
    expect(r).toMatchObject({ rows: 3, joined: 1, waiting: 2, skipped: 0, problems: [] });
    expect((await su(`select status, phone from memberships where academy_id=$1 and user_id=$2 and role='student'`, [academy, known]))[0]).toEqual({ status: "active", phone: "0300 1234567" });
    expect(await su(`select 1 from enrollments where course_id=$1 and user_id=$2 and status='active'`, [course, known])).toHaveLength(1);
    const waiting = await su(`select email, full_name, course_id from student_preregistrations where academy_id=$1 and status='pending' order by email`, [academy]);
    expect(waiting.map((w) => w.email)).toEqual(["new.person@example.test", "ok.one@example.test", "unconfirmed@example.test"]);
    expect(await su(`select 1 from memberships where academy_id=$1 and user_id=$2`, [academy, unconfirmed])).toHaveLength(0);
  });

  it("reports bad lines, skips them and still imports the good ones", async () => {
    const r = await run(assistant, rows(
      { name: "Good", email: "good@example.test" },
      { name: "Bad", email: "nope" },
      { name: "Good", email: "GOOD@example.test" },
      { name: "X", email: "short.name@example.test" },
      { name: "Phone", email: "bad.phone@example.test", phone: "abc" },
    ));
    expect(r).toMatchObject({ rows: 5, waiting: 1, joined: 0, skipped: 4 });
    expect(r.problems.map((p) => [p.row, p.reason])).toEqual([
      [2, "The email address is not valid"], [3, "This email is listed more than once"],
      [4, "The name must be 2 to 120 characters"], [5, "The phone number is not valid"],
    ]);
  });

  it("importing the same person again updates the waiting entry instead of doubling it", async () => {
    await run(assistant, rows({ name: "New Person", email: "new.person@example.test" }), course);
    await run(assistant, rows({ name: "New Person", email: "new.person@example.test", phone: "0300 7654321" }), null);
    const same = await su(`select phone, course_id from student_preregistrations where academy_id=$1 and email='new.person@example.test' and status='pending'`, [academy]);
    expect(same).toEqual([{ phone: "0300 7654321", course_id: null }]);
  });

  it("never lets a suspended student back in through a spreadsheet", async () => {
    const paused = await userWithEmail("paused.student@example.test");
    await su(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student','suspended')`, [academy, paused]);
    const r = await run(assistant, rows({ email: "paused.student@example.test" }));
    expect(r).toMatchObject({ joined: 0, skipped: 1 });
    expect(r.problems[0].reason).toMatch(/suspended or removed/);
  });

  it("checks the course, the batch and the size of the file", async () => {
    const one = rows({ email: "size@example.test" });
    expect(await failure(assistant, `select import_students($1,$2::jsonb,$3)`, [academy, one, otherCourse])).toMatch(/this academy's courses/);
    expect(await failure(assistant, `select import_students($1,$2::jsonb,null,$3)`, [academy, one, "00000000-0000-0000-0000-000000000000"])).toMatch(/this academy's batches/);
    expect(await failure(assistant, `select import_students($1,'[]'::jsonb)`, [academy])).toMatch(/no students/);
    expect(await failure(assistant, `select import_students($1,'{"a":1}'::jsonb)`, [academy])).toMatch(/could not be read/);
    const big = JSON.stringify(Array.from({ length: 501 }, (_, i) => ({ email: `bulk${i}@example.test` })));
    expect(await failure(assistant, `select import_students($1,$2::jsonb)`, [academy, big])).toMatch(/up to 500/);
    // a students-only helper may not decide who is in a batch
    expect(await failure(studentsOnly, `select import_students($1,$2::jsonb,null,$3)`, [academy, one, batch])).toMatch(/classes permission/);
  });

  it("puts people in a batch, and a full batch is reported rather than overfilled", async () => {
    const second = await userWithEmail("second@example.test");
    const third = await userWithEmail("third@example.test");
    const r = await run(assistant, rows({ email: "second@example.test" }, { email: "third@example.test" }), null, waitingBatch);
    expect(r).toMatchObject({ joined: 1, skipped: 1 });
    expect(r.problems[0].reason).toMatch(/full/);
    expect((await su(`select count(*)::int n from batch_students where batch_id=$1 and status='active'`, [waitingBatch]))[0].n).toBe(1);
    // the one that failed was rolled back completely: no half-added student
    const joined = await su(`select user_id from memberships where academy_id=$1 and user_id in ($2,$3) and role='student'`, [academy, second, third]);
    expect(joined).toHaveLength(1);
  });

  it("is refused for an academy that is not open", async () => {
    await su(`update academies set status='suspended' where id=$1`, [academy]);
    expect(await failure(assistant, `select import_students($1,$2::jsonb)`, [academy, rows({ email: "late@example.test" })])).toMatch(/not taking new students/);
    await su(`update academies set status='active' where id=$1`, [academy]);
  });

  it("is written to the audit log", async () => {
    const log = await su(`select details from audit_logs where academy_id=$1 and action='students.imported' order by created_at limit 1`, [academy]);
    expect(log[0].details).toMatchObject({ rows: 1 });
  });
});

describe("signing in claims what was waiting", () => {
  it("applies the course, the batch and the membership once the email is confirmed", async () => {
    const batch2 = (await q(owner, `select save_batch(p_academy=>$1,p_name=>'Evening') id`, [academy]))[0].id;
    await q(assistant, `select import_students($1,$2::jsonb,$3,$4)`, [academy, JSON.stringify([{ name: "Late Joiner", email: "late.joiner@example.test", phone: "0311 2223334" }]), course, batch2]);
    const stranger = await userWithEmail("someone.else@example.test");
    expect((await q(stranger, `select claim_student_preregistrations() n`))[0].n).toBe(0);

    const unconfirmed = await userWithEmail("late.joiner@example.test", false);
    expect((await q(unconfirmed, `select claim_student_preregistrations() n`))[0].n).toBe(0);
    expect(await su(`select 1 from memberships where user_id=$1`, [unconfirmed])).toHaveLength(0);

    await su(`update auth.users set email_confirmed_at = now() where id=$1`, [unconfirmed]);
    expect((await q(unconfirmed, `select claim_student_preregistrations() n`))[0].n).toBe(1);
    expect((await su(`select status, phone from memberships where academy_id=$1 and user_id=$2 and role='student'`, [academy, unconfirmed]))[0]).toEqual({ status: "active", phone: "0311 2223334" });
    expect(await su(`select 1 from enrollments where course_id=$1 and user_id=$2 and status='active'`, [course, unconfirmed])).toHaveLength(1);
    expect(await su(`select 1 from batch_students where batch_id=$1 and student_id=$2 and status='active'`, [batch2, unconfirmed])).toHaveLength(1);
    expect((await su(`select status, claimed_by from student_preregistrations where email='late.joiner@example.test'`))[0]).toEqual({ status: "claimed", claimed_by: unconfirmed });
    expect((await q(unconfirmed, `select claim_student_preregistrations() n`))[0].n).toBe(0);
  });

  it("leaves it waiting when the course is full, and joins once there is room", async () => {
    const tiny = (await q(owner, `insert into courses (academy_id,slug,title,created_by,seats) values ($1,'tiny','Tiny',$2,1) returning id`, [academy, owner]))[0].id;
    await su(`insert into enrollments (course_id,user_id) values ($1,$2)`, [tiny, s1]);
    await q(assistant, `select import_students($1,$2::jsonb,$3)`, [academy, JSON.stringify([{ email: "full.course@example.test" }]), tiny]);
    const user = await userWithEmail("full.course@example.test");
    expect((await q(user, `select claim_student_preregistrations() n`))[0].n).toBe(0);
    expect((await su(`select status from student_preregistrations where email='full.course@example.test'`))[0].status).toBe("pending");
    await su(`update enrollments set status='removed' where course_id=$1 and user_id=$2`, [tiny, s1]);
    expect((await q(user, `select claim_student_preregistrations() n`))[0].n).toBe(1);
  });

  it("does nothing for a visitor and for an academy that has paused", async () => {
    expect(await failure(null, `select claim_student_preregistrations()`)).toMatch(/permission denied/);
    await q(assistant, `select import_students($1,$2::jsonb)`, [academy, JSON.stringify([{ email: "paused.academy@example.test" }])]);
    const user = await userWithEmail("paused.academy@example.test");
    await su(`update academies set status='suspended' where id=$1`, [academy]);
    expect((await q(user, `select claim_student_preregistrations() n`))[0].n).toBe(0);
    await su(`update academies set status='active' where id=$1`, [academy]);
    expect((await q(user, `select claim_student_preregistrations() n`))[0].n).toBe(1);
  });
});

describe("the waiting list", () => {
  it("is readable by the students permission only, and never written directly", async () => {
    for (const u of [owner, fullAdmin, assistant, studentsOnly]) expect((await q(u, `select id from student_preregistrations where academy_id=$1`, [academy])).length, String(u)).toBeGreaterThan(0);
    for (const u of [announcer, teacher, s1, otherOwner]) expect(await q(u, `select id from student_preregistrations where academy_id=$1`, [academy]), String(u)).toHaveLength(0);
    expect(await failure(owner, `insert into student_preregistrations (academy_id,email) values ($1,'direct@example.test')`, [academy])).toMatch(/permission denied/);
    expect(await failure(owner, `update student_preregistrations set status='claimed'`)).toMatch(/permission denied/);
  });

  it("can be cancelled by the students permission", async () => {
    await q(assistant, `select import_students($1,$2::jsonb)`, [academy, JSON.stringify([{ email: "cancel.me@example.test" }])]);
    const id = (await su(`select id from student_preregistrations where email='cancel.me@example.test' and status='pending'`))[0].id;
    for (const u of [announcer, teacher, s1, otherOwner]) expect(await failure(u, `select cancel_preregistration($1)`, [id]), String(u)).toMatch(/Not found/);
    expect(await failure(studentsOnly, `select cancel_preregistration($1)`, [id])).toBeNull();
    expect((await su(`select status from student_preregistrations where id=$1`, [id]))[0].status).toBe("cancelled");
    const user = await userWithEmail("cancel.me@example.test");
    expect((await q(user, `select claim_student_preregistrations() n`))[0].n).toBe(0);
  });

  it("the internal step cannot be called by anyone signed in", async () => {
    expect(await failure(owner, `select apply_student_import($1,$2,null,null,null)`, [academy, s1])).toMatch(/permission denied/);
  });
});

describe("what did not change", () => {
  it("the owner and a full admin still do everything the older functions allowed", async () => {
    for (const u of [owner, fullAdmin]) {
      for (const s of SCOPES) expect((await q(u, `select has_scope($1,$2) ok`, [academy, s]))[0].ok, `${u} ${s}`).toBe(true);
    }
    expect(await failure(fullAdmin, `select * from academy_students($1)`, [academy])).toBeNull();
    expect(await failure(otherOwner, `select * from academy_students($1)`, [other])).toBeNull();
  });
});
