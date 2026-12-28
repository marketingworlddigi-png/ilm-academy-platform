import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 25: the academy platform. Plans and limits, billing from dates, admissions, students, announcements, white-labelling,
// and the platform-wide views. Everything runs against the real migrations in PGlite, as the signed-in user, so row-level
// security and the function grants are part of what is proved.

let db: Db;
let admin: string, owner: string, teacher: string, student: string, student2: string, stranger: string, rivalOwner: string;
let academy: string, rival: string, openCourse: string, paidCourse: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const root = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const state = async (id = academy) => (await root(`select academy_billing_state($1) s`, [id]))[0].s as string;

async function activate(user: string, name: string, slug: string) {
  const id = (await q(user, `select register_academy($1,$2) id`, [name, slug]))[0].id as string;
  await q(admin, `select review_academy($1,'active',null)`, [id]);
  return id;
}
async function publish(id: string) {
  const m = (await root(`insert into course_modules (course_id,title,position) values ($1,'Unit 1',1) returning id`, [id]))[0].id;
  await root(`insert into lessons (course_id,module_id,title,position,is_preview) values ($1,$2,'Lesson 1',1,true)`, [id, m]);
  await root(`update courses set status='published' where id=$1`, [id]);
}
const newCourse = async (user: string, slug: string, extra = "") =>
  (await q(user, `insert into courses (academy_id,slug,title,created_by${extra ? "," + extra.split("=")[0] : ""}) values ($1,$2,$3,$4${extra ? "," + extra.split("=")[1] : ""}) returning id`,
    [academy, slug, slug.toUpperCase() + " course", user]))[0].id as string;

beforeAll(async () => {
  db = await createDb();
  [admin, owner, teacher, student, student2, stranger, rivalOwner] = await Promise.all(
    ["admin", "owner", "teacher", "student", "student two", "stranger", "rival owner"].map((n) => newUser(db, n)));
  await db.query(`insert into platform_admins (user_id) values ($1)`, [admin]);
  academy = await activate(owner, "Noor Academy", "noor-academy");
  rival = await activate(rivalOwner, "Rival Academy", "rival-academy");
  await root(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'instructor','active')`, [academy, teacher]);
  openCourse = await newCourse(owner, "sarf");
  await publish(openCourse);
  paidCourse = await newCourse(owner, "alim", "enrollment_mode='admission'");
});

describe("subscription", () => {
  it("gives every academy a subscription on the default plan, and starts the trial only once it is approved", async () => {
    const pending = (await q(stranger, `select register_academy('Waiting Academy','waiting-academy') id`))[0].id;
    const before = (await root(`select p.code, s.status, s.trial_ends_at from academy_subscriptions s join academy_plans p on p.id=s.plan_id where s.academy_id=$1`, [pending]))[0];
    expect(before).toMatchObject({ code: "starter", status: "trialing", trial_ends_at: null });
    await q(admin, `select review_academy($1,'active',null)`, [pending]);
    const after = (await root(`select (trial_ends_at - now()) > interval '13 days' as ok, (trial_ends_at - now()) < interval '15 days' as short from academy_subscriptions where academy_id=$1`, [pending]))[0];
    expect(after).toEqual({ ok: true, short: true });
  });

  it("works out the billing state from dates, with a grace period, and only a lapsed academy stops taking new students", async () => {
    expect(await state()).toBe("trial");
    await root(`update academy_subscriptions set trial_ends_at = now() - interval '1 day' where academy_id=$1`, [academy]);
    expect(await state()).toBe("grace");
    await root(`update academy_subscriptions set trial_ends_at = now() - interval '4 days' where academy_id=$1`, [academy]);
    expect(await state()).toBe("lapsed");
    expect(await failure(student, `select join_academy($1)`, [academy])).toMatch(/not taking new students/);
    expect(await failure(student, `select submit_admission($1,null,'Ali Khan','0300 1234567')`, [academy])).toMatch(/not taking applications/);
    await root(`update academy_subscriptions set status='active', paid_through = now() + interval '2 days' where academy_id=$1`, [academy]);
    expect(await state()).toBe("active");
    await root(`update academy_subscriptions set paid_through = now() - interval '2 days' where academy_id=$1`, [academy]);
    expect(await state()).toBe("grace");
    await root(`update academy_subscriptions set paid_through = now() - interval '8 days' where academy_id=$1`, [academy]);
    expect(await state()).toBe("lapsed");
    // restore for the rest of the file
    await root(`update academy_subscriptions set status='trialing', paid_through=null, trial_ends_at = now() + interval '10 days' where academy_id=$1`, [academy]);
    expect(await state()).toBe("trial");
  });

  it("only the owner and platform administrators can read the subscription", async () => {
    expect(await q(owner, `select 1 from academy_subscriptions where academy_id=$1`, [academy])).toHaveLength(1);
    expect(await q(admin, `select 1 from academy_subscriptions`)).toHaveLength(3); // noor, rival, waiting
    expect(await q(teacher, `select 1 from academy_subscriptions where academy_id=$1`, [academy])).toHaveLength(0);
    expect(await q(rivalOwner, `select 1 from academy_subscriptions where academy_id=$1`, [academy])).toHaveLength(0);
    expect(await q(null, `select 1 from academy_plans`)).toHaveLength(3);
    expect(await failure(owner, `update academy_plans set price_paisa = 1`)).toBeNull(); // RLS filters it to zero rows
    expect((await root(`select count(*)::int n from academy_plans where price_paisa = 1`))[0].n).toBe(0);
  });
});

describe("plan limits", () => {
  it("blocks a new course beyond the plan, frees the slot when one is archived, and never limits a platform administrator", async () => {
    await root(`update academy_plans set max_courses = 3 where code='starter'`);
    await newCourse(owner, "third"); // sarf, alim, third
    expect(await failure(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'fourth','Fourth',$2)`, [academy, owner])).toMatch(/plan allows 3 courses/);
    await q(owner, `update courses set status='archived' where slug='third' and academy_id=$1`, [academy]);
    await newCourse(owner, "fourth");
    // Row-level security lets only an academy's staff add courses, so the administrator sits on this academy's staff for a moment.
    await root(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'academy_admin','active')`, [academy, admin]);
    await q(admin, `insert into courses (academy_id,slug,title,created_by) values ($1,'by-admin','By admin',$2)`, [academy, admin]);
    await root(`delete from memberships where academy_id=$1 and user_id=$2`, [academy, admin]);
    await root(`update academy_plans set max_courses = 5 where code='starter'`);
  });

  it("blocks a teacher beyond the plan", async () => {
    await root(`update academy_plans set max_teachers = 1 where code='starter'`);
    const token = (await q(owner, `select invite_to_academy($1,'second@example.test','instructor') t`, [academy]))[0].t;
    expect(await failure(stranger, `select accept_invite($1)`, [token])).toMatch(/plan allows 1 teachers/);
    await root(`update academy_plans set max_teachers = 3 where code='starter'`);
    await q(stranger, `select accept_invite($1)`, [token]);
    await root(`delete from memberships where user_id=$1 and academy_id=$2`, [stranger, academy]);
  });

  it("white-labelling is a plan feature, and the storefront shows the platform brand until it is on", async () => {
    expect(await failure(owner, `update academies set hide_platform_brand = true where id=$1`, [academy])).toMatch(/not part of your plan/);
    const growth = (await root(`select id from academy_plans where code='growth'`))[0].id;
    await q(owner, `select set_academy_plan($1,$2)`, [academy, growth]);
    await q(owner, `update academies set hide_platform_brand = true where id=$1`, [academy]);
    expect((await q(null, `select academy_storefront('noor-academy') s`))[0].s.show_brand).toBe(false);
    const starter = (await root(`select id from academy_plans where code='starter'`))[0].id;
    await q(owner, `select set_academy_plan($1,$2)`, [academy, starter]);
    expect((await q(null, `select academy_storefront('noor-academy') s`))[0].s.show_brand).toBe(true);
    expect((await root(`select hide_platform_brand h from academies where id=$1`, [academy]))[0].h).toBe(false);
  });

  it("refuses a downgrade the academy does not fit, and only the owner may change plan", async () => {
    const growth = (await root(`select id from academy_plans where code='growth'`))[0].id;
    expect(await failure(teacher, `select set_academy_plan($1,$2)`, [academy, growth])).toMatch(/Only the academy owner/);
    expect(await failure(rivalOwner, `select set_academy_plan($1,$2)`, [academy, growth])).toMatch(/Only the academy owner/);
    await root(`update academy_plans set max_courses = 1 where code='starter'`);
    await q(owner, `select set_academy_plan($1,$2)`, [academy, growth]);
    const starter = (await root(`select id from academy_plans where code='starter'`))[0].id;
    expect(await failure(owner, `select set_academy_plan($1,$2)`, [academy, starter])).toMatch(/allows 1 courses/);
    await root(`update academy_plans set max_courses = 5 where code='starter'`);
    await q(owner, `select set_academy_plan($1,$2)`, [academy, starter]);
  });
});

describe("courses and fees", () => {
  it("a course with a fee must be by admission", async () => {
    expect(await failure(owner, `insert into courses (academy_id,slug,title,created_by,fee_paisa) values ($1,'fee-open','Fee open',$2,500000)`, [academy, owner])).toMatch(/courses_fee_needs_admission|check/);
    await q(owner, `update courses set fee_paisa = 500000, fee_period = 'monthly', seats = 1 where id=$1`, [paidCourse]);
    expect((await root(`select fee_paisa, fee_period from courses where id=$1`, [paidCourse]))[0]).toEqual({ fee_paisa: 500000, fee_period: "monthly" });
  });

  it("a free open course enrolls itself and makes the person a student of the academy", async () => {
    await q(student2, `select enroll_in_course($1)`, [openCourse]);
    const m = await root(`select role, status from memberships where academy_id=$1 and user_id=$2`, [academy, student2]);
    expect(m).toEqual([{ role: "student", status: "active" }]);
    expect(await q(student2, `select is_enrolled($1) e`, [openCourse])).toEqual([{ e: true }]);
  });

  it("an admission course cannot be entered by self-enrolling", async () => {
    await publish(paidCourse);
    expect(await failure(student, `select enroll_in_course($1)`, [paidCourse])).toMatch(/by admission/);
  });
});

describe("admissions", () => {
  let application: string;
  it("a signed-in person applies; the application is validated and cannot be repeated", async () => {
    expect(await failure(null, `select submit_admission($1,$2,'Ali Khan','0300 1234567')`, [academy, paidCourse])).toMatch(/permission denied|Sign in/);
    expect(await failure(student, `select submit_admission($1,$2,'A','0300 1234567')`, [academy, paidCourse])).toMatch(/full name/);
    expect(await failure(student, `select submit_admission($1,$2,'Ali Khan','abc')`, [academy, paidCourse])).toMatch(/phone/);
    expect(await failure(student, `select submit_admission($1,$2,'Ali Khan','0300 1234567')`, [rival, paidCourse])).toMatch(/Course not found/);
    application = (await q(student, `select submit_admission($1,$2,'Ali Khan','0300 1234567','I want to join') id`, [academy, paidCourse]))[0].id;
    expect(await failure(student, `select submit_admission($1,$2,'Ali Khan','0300 1234567')`, [academy, paidCourse])).toMatch(/already applied/);
  });

  it("the applicant and the academy's owner see it; teachers and other academies do not", async () => {
    expect(await q(student, `select 1 from admissions`)).toHaveLength(1);
    expect(await q(owner, `select 1 from admissions`)).toHaveLength(1);
    expect(await q(admin, `select 1 from admissions`)).toHaveLength(1);
    expect(await q(teacher, `select 1 from admissions`)).toHaveLength(0);
    expect(await q(rivalOwner, `select 1 from admissions`)).toHaveLength(0);
    expect(await q(stranger, `select 1 from admissions`)).toHaveLength(0);
    expect(await q(null, `select 1 from admissions`).catch(() => [])).toHaveLength(0);
  });

  it("only the owner decides; approving enrolls the student, and a full course refuses the next one", async () => {
    expect(await failure(teacher, `select decide_admission($1,'approved')`, [application])).toMatch(/not found/i);
    expect(await failure(rivalOwner, `select decide_admission($1,'approved')`, [application])).toMatch(/not found/i);
    expect(await failure(owner, `select decide_admission($1,'maybe')`, [application])).toMatch(/Choose/);
    await q(owner, `select decide_admission($1,'contacted','Called on WhatsApp')`, [application]);
    await q(owner, `select decide_admission($1,'approved')`, [application]);
    expect(await q(student, `select is_enrolled($1) e`, [paidCourse])).toEqual([{ e: true }]);
    expect((await root(`select status, staff_note from admissions where id=$1`, [application]))[0]).toEqual({ status: "approved", staff_note: "Called on WhatsApp" });
    expect(await failure(owner, `select decide_admission($1,'rejected')`, [application])).toMatch(/already been closed/);
    // seats = 1 and it is taken
    const second = (await q(stranger, `select submit_admission($1,$2,'Sara Noor','+92 300 7654321') id`, [academy, paidCourse]))[0].id;
    expect(await failure(owner, `select decide_admission($1,'approved')`, [second])).toMatch(/full/);
    await q(owner, `select decide_admission($1,'rejected','No seats left')`, [second]);
    expect((await root(`select status from admissions where id=$1`, [second]))[0].status).toBe("rejected");
  });

  it("an applicant can withdraw their own open application, nobody else's", async () => {
    const id = (await q(student2, `select submit_admission($1,null,'Zaid Ali','0300 1112223') id`, [academy]))[0].id;
    expect(await failure(stranger, `select withdraw_admission($1)`, [id])).toMatch(/not found/i);
    await q(student2, `select withdraw_admission($1)`, [id]);
    expect((await root(`select status from admissions where id=$1`, [id]))[0].status).toBe("withdrawn");
  });

  it("a closed admissions switch stops applications", async () => {
    await q(owner, `update academies set admissions_open=false where id=$1`, [academy]);
    expect(await failure(student2, `select submit_admission($1,null,'Zaid Ali','0300 1112223')`, [academy])).toMatch(/not taking applications/);
    expect((await q(null, `select academy_storefront('noor-academy') s`))[0].s.accepting).toBe(false);
    await q(owner, `update academies set admissions_open=true where id=$1`, [academy]);
    expect((await q(null, `select academy_storefront('noor-academy') s`))[0].s.accepting).toBe(true);
  });
});

describe("students", () => {
  it("lists the roster with progress for the owner only, email and phone included", async () => {
    const rows = await q(owner, `select * from academy_students($1)`, [academy]);
    const ali = rows.find((r) => r.user_id === student);
    expect(ali).toMatchObject({ full_name: "student", status: "active", phone: "0300 1234567", course_count: 1 });
    expect(ali.email).toMatch(/@example\.test$/);
    expect(rows.map((r) => r.user_id)).toContain(student2);
    expect(await failure(teacher, `select * from academy_students($1)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(student, `select * from academy_students($1)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(rivalOwner, `select * from academy_students($1)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(null, `select * from academy_students($1)`, [academy])).toMatch(/permission denied/);
    expect(await q(admin, `select * from academy_students($1)`, [academy])).toHaveLength(rows.length);
  });

  it("a suspended student cannot open the course or apply; reinstating restores everything", async () => {
    await q(owner, `select set_student_status($1,$2,'suspended')`, [academy, student]);
    expect(await q(student, `select is_enrolled($1) e`, [paidCourse])).toEqual([{ e: false }]);
    expect(await failure(student, `select submit_admission($1,$2,'Ali Khan','0300 1234567')`, [academy, openCourse])).toMatch(/cannot apply/);
    expect(await failure(student, `select join_academy($1)`, [academy])).toMatch(/cannot join/);
    await q(owner, `select set_student_status($1,$2,'active')`, [academy, student]);
    expect(await q(student, `select is_enrolled($1) e`, [paidCourse])).toEqual([{ e: true }]);
    expect(await failure(teacher, `select set_student_status($1,$2,'suspended')`, [academy, student])).toMatch(/Not allowed/);
    expect((await root(`select 1 from audit_logs where action='student.suspended' and academy_id=$1`, [academy]))).toHaveLength(1);
  });

  it("lists the team (owner first, then teachers) for staff only", async () => {
    const team = await q(owner, `select * from academy_team($1)`, [academy]);
    expect(team.map((r) => r.role)).toEqual(["academy_owner", "instructor"]);
    expect(team[1]).toMatchObject({ user_id: teacher, status: "active" });
    expect(team[0].email).toMatch(/@example\.test$/);
    expect(await failure(teacher, `select * from academy_team($1)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(student, `select * from academy_team($1)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(rivalOwner, `select * from academy_team($1)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(null, `select * from academy_team($1)`, [academy])).toMatch(/permission denied/);
  });

  it("joining an academy makes a student with a phone number the academy can see", async () => {
    await q(stranger, `select join_academy($1,'0311 5551212')`, [academy]);
    expect((await root(`select phone from memberships where academy_id=$1 and user_id=$2 and role='student'`, [academy, stranger]))[0].phone).toBe("0311 5551212");
    expect(await failure(stranger, `select join_academy($1,'nope')`, [academy])).toMatch(/valid phone/);
    expect(await failure(stranger, `select join_academy($1)`, ["00000000-0000-0000-0000-000000000000"])).toMatch(/not found/i);
  });
});

describe("dashboard data", () => {
  it("shows the academy its own numbers, to its teachers, and nobody else", async () => {
    const o = (await q(owner, `select academy_overview($1) o`, [academy]))[0].o;
    expect(o).toMatchObject({ teachers: 1, courses_published: 2, admissions_new: 0 });
    expect(o.students).toBeGreaterThanOrEqual(3);
    expect(o.series).toHaveLength(14);
    expect((await q(teacher, `select academy_overview($1) o`, [academy]))[0].o.students).toBe(o.students);
    expect(await failure(student, `select academy_overview($1)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(rivalOwner, `select academy_overview($1)`, [academy])).toMatch(/Not allowed/);
  });

  it("lists each course with its enrolment and pending applications", async () => {
    const rows = await q(owner, `select * from academy_course_stats($1)`, [academy]);
    const alim = rows.find((r) => r.slug === "alim");
    expect(alim).toMatchObject({ enrollment_mode: "admission", fee_paisa: 500000, seats: 1, enrolled: 1, pending_admissions: 0 });
    expect(await failure(student, `select * from academy_course_stats($1)`, [academy])).toMatch(/Not allowed/);
  });

  it("an academy's activity feed shows its own events only; the platform feed is for administrators", async () => {
    await q(rivalOwner, `insert into courses (academy_id,slug,title,created_by) values ($1,'rival-course','Rival course',$2)`, [rival, rivalOwner]);
    const mine = await q(owner, `select * from academy_activity($1, 50)`, [academy]);
    expect(mine.length).toBeGreaterThan(3);
    expect(new Set(mine.map((r) => r.academy_id))).toEqual(new Set([academy]));
    expect(mine.map((r) => r.kind)).toEqual(expect.arrayContaining(["enrolled", "admission", "joined"]));
    expect(mine.some((r) => /enrolled in/.test(r.summary))).toBe(true);
    expect(await failure(owner, `select * from academy_activity(null, 10)`)).toMatch(/Not allowed/);
    expect(await failure(teacher, `select * from academy_activity($1, 10)`, [academy])).toMatch(/Not allowed/);
    const all = await q(admin, `select * from academy_activity(null, 200)`);
    expect(new Set(all.map((r) => r.academy_id)).size).toBeGreaterThanOrEqual(2);
  });
});

describe("announcements", () => {
  it("teachers announce to a course, the owner to everyone, and each student reads only what is theirs", async () => {
    await q(teacher, `insert into academy_announcements (academy_id,course_id,title,body,created_by) values ($1,$2,'Sarf test Friday','Revise unit one.',$3)`, [academy, openCourse, teacher]);
    expect(await failure(teacher, `insert into academy_announcements (academy_id,title,body,created_by) values ($1,'To all','Hello everyone',$2)`, [academy, teacher])).toMatch(/owner or an admin/);
    await q(owner, `insert into academy_announcements (academy_id,title,body,created_by,pinned) values ($1,'Eid holidays','Closed for three days.',$2,true)`, [academy, owner]);
    expect(await failure(owner, `insert into academy_announcements (academy_id,course_id,title,body,created_by) values ($1,$2,'Wrong','Not mine',$3)`, [academy, (await root(`select id from courses where academy_id=$1`, [rival]))[0].id, owner])).toMatch(/does not belong/);
    // student2 is in "sarf"; student is in "alim"; stranger only joined
    expect((await q(student2, `select title from academy_announcements order by title`)).map((r) => r.title)).toEqual(["Eid holidays", "Sarf test Friday"]);
    expect((await q(student, `select title from academy_announcements`)).map((r) => r.title)).toEqual(["Eid holidays"]);
    expect((await q(stranger, `select title from academy_announcements`)).map((r) => r.title)).toEqual(["Eid holidays"]);
    expect(await q(rivalOwner, `select 1 from academy_announcements`)).toHaveLength(0);
    expect(await q(null, `select 1 from academy_announcements`).catch(() => [])).toHaveLength(0);
    expect(await q(teacher, `select 1 from academy_announcements`)).toHaveLength(2);
  });

  it("a student cannot post or edit", async () => {
    expect(await failure(student2, `insert into academy_announcements (academy_id,course_id,title,body,created_by) values ($1,$2,'Hi','I post',$3)`, [academy, openCourse, student2])).toMatch(/row-level security/);
    await q(student2, `update academy_announcements set title='Changed' where academy_id=$1`, [academy]);
    expect((await root(`select count(*)::int n from academy_announcements where title='Changed'`))[0].n).toBe(0);
  });
});

describe("billing the academy", () => {
  let invoice: string;
  it("creates one invoice at the plan price, only for the owner, and does not duplicate it", async () => {
    expect(await failure(teacher, `select create_academy_invoice($1,1)`, [academy])).toMatch(/Only the academy owner/);
    expect(await failure(rivalOwner, `select create_academy_invoice($1,1)`, [academy])).toMatch(/Only the academy owner/);
    expect(await failure(owner, `select create_academy_invoice($1,13)`, [academy])).toMatch(/1 to 12/);
    invoice = (await q(owner, `select create_academy_invoice($1,2) id`, [academy]))[0].id;
    expect((await q(owner, `select create_academy_invoice($1,1) id`, [academy]))[0].id).toBe(invoice);
    const row = (await root(`select amount_paisa, plan_name, status, period_end - period_start d from academy_invoices where id=$1`, [invoice]))[0];
    expect(row).toMatchObject({ amount_paisa: 499900 * 2, plan_name: "Starter", status: "open" });
    expect(row.d).toBeGreaterThanOrEqual(59);
    const b = (await q(owner, `select academy_billing($1) b`, [academy]))[0].b;
    expect(b).toMatchObject({ state: "trial", plan: { code: "starter" }, invoice: { status: "open", code: expect.stringMatching(/^INV-/) } });
    expect(b.usage.teachers).toBe(1);
  });

  it("takes the payment details once, and refuses a reused transaction ID", async () => {
    expect(await failure(owner, `select submit_invoice_payment($1,'bank_transfer','TXN123456')`, [invoice])).toMatch(/payment methods/);
    await root(`update payment_methods set is_active=true where code in ('bank_transfer','jazzcash')`);
    expect(await failure(owner, `select submit_invoice_payment($1,'bank_transfer','12')`, [invoice])).toMatch(/transaction ID/);
    expect(await failure(teacher, `select submit_invoice_payment($1,'bank_transfer','TXN123456')`, [invoice])).toMatch(/not found/i);
    await q(owner, `select submit_invoice_payment($1,'bank_transfer','TXN-123456','Paid from HBL')`, [invoice]);
    expect((await root(`select status, reference_norm from academy_invoices where id=$1`, [invoice]))[0]).toEqual({ status: "submitted", reference_norm: "TXN123456" });
    expect(await failure(owner, `select submit_invoice_payment($1,'jazzcash','TXN123456')`, [invoice])).toMatch(/not waiting for payment/);
  });

  it("only a platform administrator reviews; rejecting needs a reason and reopens it; approving extends the subscription", async () => {
    expect(await failure(owner, `select review_invoice($1,true)`, [invoice])).toMatch(/Not allowed/);
    expect(await failure(admin, `select review_invoice($1,false)`, [invoice])).toMatch(/Say why/);
    await q(admin, `select review_invoice($1,false,'Amount does not match')`, [invoice]);
    expect((await root(`select status, review_note, reference from academy_invoices where id=$1`, [invoice]))[0]).toEqual({ status: "open", review_note: "Amount does not match", reference: null });
    await q(owner, `select submit_invoice_payment($1,'jazzcash','TXN-123456')`, [invoice]); // the ID is free again
    await q(admin, `select review_invoice($1,true,'Received')`, [invoice]);
    const s = (await root(`select status, paid_through > now() + interval '55 days' ok from academy_subscriptions where academy_id=$1`, [academy]))[0];
    expect(s).toEqual({ status: "active", ok: true });
    expect(await state()).toBe("active");
    expect((await root(`select 1 from audit_logs where action='invoice.paid' and academy_id=$1`, [academy]))).toHaveLength(1);
    expect(await failure(admin, `select review_invoice($1,true)`, [invoice])).toMatch(/submitted payment/);
  });

  it("the next invoice starts where the paid period ends, and can be voided", async () => {
    const next = (await q(owner, `select create_academy_invoice($1,1) id`, [academy]))[0].id;
    const paid = (await root(`select period_end p from academy_invoices where id=$1`, [invoice]))[0].p;
    const start = (await root(`select period_start p from academy_invoices where id=$1`, [next]))[0].p;
    expect(new Date(start).toISOString().slice(0, 10)).toBe(new Date(paid).toISOString().slice(0, 10));
    expect(await failure(owner, `select void_invoice($1)`, [next])).toMatch(/Not allowed/);
    await q(admin, `select void_invoice($1,'Raised by mistake')`, [next]);
    expect((await root(`select status from academy_invoices where id=$1`, [next]))[0].status).toBe("void");
  });

  it("platform administrators can extend access; nobody else can", async () => {
    expect(await failure(owner, `select extend_academy_subscription($1,30)`, [academy])).toMatch(/Not allowed/);
    const before = (await root(`select paid_through p from academy_subscriptions where academy_id=$1`, [academy]))[0].p;
    await q(admin, `select extend_academy_subscription($1,30,'Founding partner')`, [academy]);
    const after = (await root(`select paid_through p, note from academy_subscriptions where academy_id=$1`, [academy]))[0];
    expect(new Date(after.p).getTime() - new Date(before).getTime()).toBeGreaterThan(29 * 86400000);
    expect(after.note).toBe("Founding partner");
    expect(await failure(admin, `select extend_academy_subscription($1,0)`, [academy])).toMatch(/1 to 730/);
  });
});

describe("the platform's own view", () => {
  it("is for platform administrators only", async () => {
    for (const who of [owner, teacher, student, rivalOwner]) {
      expect(await failure(who, `select platform_overview()`)).toMatch(/Not allowed/);
      expect(await failure(who, `select * from platform_academies()`)).toMatch(/Not allowed/);
    }
    expect(await failure(null, `select platform_overview()`)).toMatch(/permission denied/);
  });

  it("adds up academies, money and learning", async () => {
    const o = (await q(admin, `select platform_overview() o`))[0].o;
    expect(o.academies).toMatchObject({ active: 3, pending: 0 });
    expect(o.billing.paying).toBe(1);
    expect(o.billing.mrr_paisa).toBe(499900);
    expect(o.billing.collected_30d_paisa).toBe(499900 * 2);
    expect(o.billing.awaiting_review).toBe(0);
    expect(o.learning.students).toBeGreaterThanOrEqual(3);
    expect(o.learning.courses_published).toBe(2);
    expect(o.series).toHaveLength(14);
  });

  it("lists every academy with its plan, owner, usage and billing state", async () => {
    const rows = await q(admin, `select * from platform_academies()`);
    expect(rows).toHaveLength(3);
    const noor = rows.find((r) => r.slug === "noor-academy");
    expect(noor).toMatchObject({ status: "active", plan_code: "starter", billing_state: "active", teachers: 1, courses_published: 2, owner_name: "owner" });
    expect(noor.students).toBeGreaterThanOrEqual(3);
    expect(noor.owner_email).toMatch(/@example\.test$/);
    expect(noor.last_active).not.toBeNull();
  });
});

describe("the public storefront", () => {
  it("shows an approved academy to anyone, with only what it publishes, and nothing for one still in review", async () => {
    await q(owner, `update academies set tagline='Learn with understanding', brand_color='#7a1f3d', city='Lahore', country='PK', contact_whatsapp='+92 300 1234567' where id=$1`, [academy]);
    const s = (await q(null, `select academy_storefront('Noor-Academy') s`))[0].s;
    expect(s).toMatchObject({ name: "Noor Academy", tagline: "Learn with understanding", brand_color: "#7a1f3d", city: "Lahore", courses: 2, teachers: 1 });
    expect(s).not.toHaveProperty("owner_id");
    expect(s).not.toHaveProperty("status_note");
    await q(stranger, `select register_academy('Hidden Academy','hidden-academy')`);
    expect((await q(null, `select academy_storefront('hidden-academy') s`))[0].s).toBeNull();
    expect((await q(null, `select academy_storefront('nope') s`))[0].s).toBeNull();
  });

  it("validates branding in the database", async () => {
    expect(await failure(owner, `update academies set brand_color='red' where id=$1`, [academy])).toMatch(/brand_color|check/);
    expect(await failure(owner, `update academies set website_url='javascript:alert(1)' where id=$1`, [academy])).toMatch(/website_url|check/);
    expect(await failure(owner, `update academies set logo_url='http://insecure.example/x.png' where id=$1`, [academy])).toMatch(/logo_url|check/);
    expect(await failure(owner, `update academies set contact_email='not an email' where id=$1`, [academy])).toMatch(/contact_email|check/);
    expect(await failure(rivalOwner, `update academies set tagline='Hijack' where id=$1`, [academy])).toBeNull(); // RLS hides the row: zero rows updated
    expect((await root(`select tagline from academies where id=$1`, [academy]))[0].tagline).toBe("Learn with understanding");
  });

  it("an academy cannot change its own status or web address", async () => {
    expect(await failure(owner, `update academies set slug='new-slug' where id=$1`, [academy])).toMatch(/platform administrator/);
    expect(await failure(owner, `update academies set status='suspended' where id=$1`, [academy])).toMatch(/platform administrator/);
  });
});
