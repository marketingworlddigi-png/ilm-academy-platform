import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

let db: Db;
let owner: string, fullAdmin: string, feesHelper: string, admissionsHelper: string, classesHelper: string, teacher: string, otherOwner: string;
let s1: string, s2: string, s3: string, outsider: string;
let academy: string, other: string, course: string, batch: string;
let today: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const day = (n: number) => { const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const hoursFromNow = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
const inbox = (user: string, kind?: string) => su(`select * from notifications where user_id=$1 ${kind ? "and kind=$2" : ""} order by created_at, id`, kind ? [user, kind] : [user]);
const emails = (user: string, kind?: string) => su(`select * from email_outbox where user_id=$1 ${kind ? "and kind=$2" : ""} order by created_at, id`, kind ? [user, kind] : [user]);
const announce = (title: string, o: { course?: string | null; email?: boolean; by?: string } = {}) => {
  const by = o.by ?? owner;
  return q(by, `insert into academy_announcements (academy_id,course_id,title,body,created_by,send_email) values ($1,$2,$3,'Please read this carefully.',$4,$5) returning id`,
    [academy, o.course ?? null, title, by, o.email ?? false]).then((r) => r[0].id as string);
};
const newSession = async (b: string, startsAt: string, title = "Lesson", status = "scheduled") =>
  (await su(`insert into class_sessions (academy_id,batch_id,title,starts_at,ends_at,status) values ($1,$2,$3,$4::timestamptz,$4::timestamptz + interval '1 hour',$5) returning id`, [academy, b, title, startsAt, status]))[0].id as string;

beforeAll(async () => {
  db = await createDb();
  [owner, fullAdmin, feesHelper, admissionsHelper, classesHelper, teacher, otherOwner, s1, s2, s3, outsider] = await Promise.all(
    ["owner", "fullAdmin", "feesHelper", "admissionsHelper", "classesHelper", "teacher", "otherOwner", "s1", "s2", "s3", "outsider"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Notify Academy','notify-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Academy','other-academy') r`))[0].r;
  await db.exec(`update academies set status='active', brand_color='#0e5a43', contact_email='office@notify.test' where slug='notify-academy'; update academies set status='active' where slug='other-academy'`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values
       ($1,$2,'academy_admin',null), ($1,$3,'academy_admin',array['fees']), ($1,$4,'academy_admin',array['admissions']), ($1,$5,'academy_admin',array['classes']),
       ($1,$6,'instructor',null), ($1,$7,'student',null), ($1,$8,'student',null), ($1,$9,'student',null), ($10,$11,'student',null)`,
    [academy, fullAdmin, feesHelper, admissionsHelper, classesHelper, teacher, s1, s2, s3, other, outsider],
  );
  course = (await su(`insert into courses (academy_id,slug,title,created_by) values ($1,'sarf','Sarf Basics',$2) returning id`, [academy, owner]))[0].id;
  await su(`insert into enrollments (course_id,user_id) values ($1,$2)`, [course, s1]);
  batch = (await su(`insert into academy_batches (academy_id,name,teacher_id) values ($1,'Evening',$2) returning id`, [academy, teacher]))[0].id;
  today = (await su(`select local_today()::text d`))[0].d;
});

describe("announcements", () => {
  it("reach every student and teacher of the academy, except the author, and nobody outside", async () => {
    await announce("Eid holidays");
    for (const u of [s1, s2, s3, teacher]) {
      const n = await inbox(u, "announcement");
      expect(n, String(u)).toHaveLength(1);
      expect(n[0]).toMatchObject({ title: "Eid holidays", academy_id: academy, link: "/learn/notifications", read_at: null });
      expect(n[0].body).toBe("Please read this carefully.");
      expect(n[0].params).toMatchObject({ academy: "Notify Academy" });
    }
    for (const u of [owner, fullAdmin, feesHelper, outsider, otherOwner]) expect(await inbox(u, "announcement"), String(u)).toHaveLength(0);
  });

  it("send no email unless the author asked for it", async () => {
    expect(await emails(s1, "announcement")).toHaveLength(0);
    await announce("Fee reminder day", { email: true });
    const e = await emails(s1, "announcement");
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ academy_id: academy, subject: "Fee reminder day", status: "queued", attempts: 0 });
    expect(e[0].to_email).toMatch(/^s1\..*@example\.test$/);
  });

  it("a course announcement reaches only that course's students", async () => {
    await announce("Sarf quiz on Friday", { course: course, by: teacher });
    expect(await inbox(s1, "announcement").then((r) => r.filter((x) => x.title === "Sarf quiz on Friday"))).toHaveLength(1);
    for (const u of [s2, s3, teacher, outsider]) expect((await inbox(u, "announcement")).filter((x) => x.title === "Sarf quiz on Friday"), String(u)).toHaveLength(0);
  });

  it("respect a person's choice to stop emails, but still fill their inbox", async () => {
    await q(s2, `select set_email_notifications(false)`);
    await announce("Library hours", { email: true });
    expect((await inbox(s2, "announcement")).filter((x) => x.title === "Library hours")).toHaveLength(1);
    expect((await emails(s2, "announcement")).filter((x) => x.subject === "Library hours")).toHaveLength(0);
    expect((await emails(s1, "announcement")).filter((x) => x.subject === "Library hours")).toHaveLength(1);
    await q(s2, `select set_email_notifications(true)`);
    await announce("Library hours again", { email: true });
    expect((await emails(s2, "announcement")).filter((x) => x.subject === "Library hours again")).toHaveLength(1);
  });

  it("let a student switch emails on and off for themselves only", async () => {
    expect(await failure(null, `select set_email_notifications(false)`)).toMatch(/permission denied/);
    expect(await failure(s1, `select set_email_notifications(null)`)).toMatch(/on or off/);
    await q(s3, `select set_email_notifications(false)`);
    expect(await q(s3, `select email_enabled from notification_prefs`)).toEqual([{ email_enabled: false }]);
    expect(await q(s1, `select * from notification_prefs where user_id=$1`, [s3])).toHaveLength(0);
    await q(s3, `select set_email_notifications(true)`);
  });

  it("tell the author how many people they would reach", async () => {
    expect((await q(owner, `select announcement_reach($1) n`, [academy]))[0].n).toBe(4);
    expect((await q(teacher, `select announcement_reach($1,$2) n`, [academy, course]))[0].n).toBe(1);
    expect(await failure(s1, `select announcement_reach($1)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(otherOwner, `select announcement_reach($1)`, [academy])).toMatch(/Not allowed/);
  });
});

describe("classes", () => {
  it("tell a student when they are added to a batch, once a day at most", async () => {
    await su(`insert into batch_students (batch_id,student_id,academy_id) values ($1,$2,$3), ($1,$4,$3)`, [batch, s1, academy, s2]);
    const n = await inbox(s1, "batch_added");
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ title: "You were added to Evening", link: "/learn/classes" });
    expect(n[0].params).toEqual({ batch: "Evening" });
    expect(await emails(s1, "batch_added")).toHaveLength(1);
    await su(`update batch_students set status='left' where batch_id=$1 and student_id=$2`, [batch, s1]);
    await su(`update batch_students set status='active' where batch_id=$1 and student_id=$2`, [batch, s1]);
    expect(await inbox(s1, "batch_added")).toHaveLength(1);
  });

  it("tell the batch when a class is cancelled, only once", async () => {
    const id = await newSession(batch, hoursFromNow(100), "Nahw lesson");
    await su(`update class_sessions set status='cancelled' where id=$1`, [id]);
    for (const u of [s1, s2]) {
      const n = await inbox(u, "class_cancelled");
      expect(n, String(u)).toHaveLength(1);
      expect(n[0].title).toBe("Class cancelled: Nahw lesson");
      expect(n[0].params).toMatchObject({ batch: "Evening", title: "Nahw lesson" });
    }
    expect(await inbox(s3, "class_cancelled")).toHaveLength(0);
    await su(`update class_sessions set status='cancelled', note='again' where id=$1`, [id]);
    expect(await inbox(s1, "class_cancelled")).toHaveLength(1);
  });
});

describe("class reminders", () => {
  it("are for service jobs only", async () => {
    for (const u of [owner, fullAdmin, s1, null]) expect(await failure(u, `select queue_class_reminders()`), String(u)).toMatch(/permission denied/);
    expect((await su(`select has_function_privilege('authenticated','queue_class_reminders(integer)','execute') a, has_function_privilege('service_role','queue_class_reminders(integer)','execute') b`))[0]).toEqual({ a: false, b: true });
  });

  it("remind the batch and its teacher about classes starting soon, once each", async () => {
    const soon = await newSession(batch, hoursFromNow(5), "Sarf lesson");
    const later = await newSession(batch, hoursFromNow(40), "Next week");
    const past = await newSession(batch, hoursFromNow(-3), "Already done");
    const cancelled = await newSession(batch, hoursFromNow(6), "Cancelled one", "cancelled");
    const sent = await su(`select queue_class_reminders() n`);
    expect(sent[0].n).toBe(3);
    for (const u of [s1, s2, teacher]) {
      const n = await inbox(u, "class_reminder");
      expect(n, String(u)).toHaveLength(1);
      expect(n[0].title).toMatch(/^Class: Sarf lesson at /);
      expect(n[0].params).toMatchObject({ batch: "Evening", title: "Sarf lesson" });
    }
    expect(await inbox(s3, "class_reminder")).toHaveLength(0);
    expect(await inbox(owner, "class_reminder")).toHaveLength(0);
    expect((await su(`select reminder_sent_at is not null r from class_sessions where id=$1`, [soon]))[0].r).toBe(true);
    for (const id of [later, past, cancelled]) expect((await su(`select reminder_sent_at is null r from class_sessions where id=$1`, [id]))[0].r, id).toBe(true);
    expect((await su(`select queue_class_reminders() n`))[0].n).toBe(0);
    expect(await emails(s1, "class_reminder")).toHaveLength(1);
  });

  it("remind again when a class moves, and can look further ahead", async () => {
    const id = (await su(`select id from class_sessions where title='Sarf lesson'`))[0].id;
    await su(`update class_sessions set starts_at = $2::timestamptz, ends_at = $2::timestamptz + interval '1 hour' where id=$1`, [id, hoursFromNow(8)]);
    expect((await su(`select reminder_sent_at is null r from class_sessions where id=$1`, [id]))[0].r).toBe(true);
    expect((await su(`select queue_class_reminders() n`))[0].n).toBe(3);
    expect((await su(`select queue_class_reminders(48) n`))[0].n).toBe(3);
    expect((await su(`select queue_class_reminders(48) n`))[0].n).toBe(0);
  });
});

describe("fees", () => {
  const charge = (title: string, students: string[], due: string, n = 1, amount = 100000) =>
    q(owner, `select create_fees(p_academy=>$1,p_title=>$2,p_amount_paisa=>$3,p_due_on=>$4,p_students=>array[${students.map((s) => `'${s}'`).join(",")}]::uuid[],p_installments=>$5) r`, [academy, title, amount, due, n]);

  it("a new fee tells each student once, whatever the number of instalments", async () => {
    await charge("Quarter fee", [s1, s2], day(30), 3);
    for (const u of [s1, s2]) {
      const n = (await inbox(u, "fee_new")).filter((x) => x.params.title === "Quarter fee");
      expect(n, String(u)).toHaveLength(1);
      expect(n[0]).toMatchObject({ title: "New fee: Quarter fee", link: "/learn/fees" });
      // The first instalment is what the student owes first: $1,000 split three ways is 333.33 (the odd cent goes on the last one).
      expect(n[0].body).toMatch(/^\$333\.33 due \d{1,2} [A-Z][a-z]{2} \d{4} \(3 instalments\)$/);
      expect(n[0].params).toMatchObject({ amount_paisa: 33333, installments: 3, due_on: day(30) });
    }
    expect((await emails(s1, "fee_new")).filter((x) => x.subject === "New fee: Quarter fee")).toHaveLength(1);
    expect((await inbox(s3, "fee_new")).filter((x) => x.params.title === "Quarter fee")).toHaveLength(0);
  });

  it("reminds about fees due soon once, and overdue fees once a week", async () => {
    await charge("Due soon", [s3], day(2));
    await charge("Overdue", [s3], day(-6));
    await charge("Far away", [s3], day(40));
    const sent = (await su(`select queue_fee_reminders() n`))[0].n;
    expect(sent).toBeGreaterThanOrEqual(2);
    const due = await inbox(s3, "fee_due");
    const late = await inbox(s3, "fee_overdue");
    expect(due.map((x) => x.params.title)).toEqual(["Due soon"]);
    expect(late.map((x) => x.params.title)).toEqual(["Overdue"]);
    expect(late[0].title).toBe("Overdue: Overdue ($1,000)");
    expect(due[0].params).toMatchObject({ balance_paisa: 100000, installment_no: 1, installment_of: 1 });
    expect((await su(`select queue_fee_reminders() n`))[0].n).toBe(0);
    expect(await emails(s3, "fee_overdue")).toHaveLength(1);
  });

  it("does not remind about paid or cancelled fees", async () => {
    await charge("Paid already", [s3], day(1));
    await charge("Cancelled", [s3], day(-3));
    const paid = (await su(`select id from student_fees where title='Paid already'`))[0].id;
    await q(owner, `select record_fee_payment($1,100000,'cash')`, [paid]);
    const cid = (await su(`select charge_id from student_fees where title='Cancelled'`))[0].charge_id;
    await q(owner, `select cancel_charge($1,$2,null)`, [academy, cid]);
    await su(`select queue_fee_reminders()`);
    expect((await inbox(s3, "fee_due")).some((x) => x.params.title === "Paid already")).toBe(false);
    expect((await inbox(s3, "fee_overdue")).some((x) => x.params.title === "Cancelled")).toBe(false);
  });

  it("is for service jobs only", async () => {
    for (const u of [owner, s1, null]) expect(await failure(u, `select queue_fee_reminders()`), String(u)).toMatch(/permission denied/);
  });
});

describe("payments", () => {
  let fee: string, pendingId: string;
  const proof = async (student: string, name: string) => {
    const p = `${academy}/${student}/${name}`;
    await su(`insert into storage.objects (bucket_id,name) values ('fee-proofs',$1)`, [p]);
    return p;
  };

  it("tell the staff who handle fees when a proof is waiting, without an email", async () => {
    await q(owner, `select create_fees(p_academy=>$1,p_title=>'Registration',p_amount_paisa=>50000,p_due_on=>$2,p_students=>array['${s1}']::uuid[])`, [academy, day(10)]);
    fee = (await su(`select id from student_fees where title='Registration'`))[0].id;
    pendingId = (await q(s1, `select submit_fee_payment($1,20000,'bank_transfer','NTF-1001',$2) id`, [fee, await proof(s1, "a.png")]))[0].id;
    for (const u of [owner, fullAdmin, feesHelper]) {
      const n = await inbox(u, "payment_submitted");
      expect(n, String(u)).toHaveLength(1);
      expect(n[0]).toMatchObject({ title: "s1 sent a payment of $200", body: "Registration", link: "/academy/notify-academy/fees" });
      expect(await emails(u, "payment_submitted")).toHaveLength(0);
    }
    for (const u of [admissionsHelper, classesHelper, teacher, s1, s2, otherOwner]) expect(await inbox(u, "payment_submitted"), String(u)).toHaveLength(0);
  });

  it("an approval tells the student with the receipt number", async () => {
    await q(feesHelper, `select decide_fee_payment($1,true)`, [pendingId]);
    const n = await inbox(s1, "payment_received");
    expect(n).toHaveLength(1);
    expect(n[0].title).toBe("Payment received: $200");
    expect(n[0].params).toMatchObject({ title: "Registration", amount_paisa: 20000, receipt_no: expect.stringMatching(/^R-\d{5}$/) });
    expect(await emails(s1, "payment_received")).toHaveLength(1);
  });

  it("cash recorded by the academy tells the student too", async () => {
    await q(owner, `select record_fee_payment($1,10000,'cash')`, [fee]);
    expect(await inbox(s1, "payment_received")).toHaveLength(2);
  });

  it("a rejection gives the student the reason", async () => {
    const id = (await q(s1, `select submit_fee_payment($1,5000,'jazzcash','NTF-1002',$2) id`, [fee, await proof(s1, "b.png")]))[0].id;
    await q(owner, `select decide_fee_payment($1,false,'The screenshot is unreadable')`, [id]);
    const n = await inbox(s1, "payment_rejected");
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ title: "Payment not accepted: $50", body: "The screenshot is unreadable" });
    expect(n[0].params).toMatchObject({ reason: "The screenshot is unreadable" });
  });

  it("voiding a payment tells the student", async () => {
    const id = (await su(`select id from fee_payments where student_id=$1 and status='approved' and method='cash'`, [s1]))[0].id;
    await q(owner, `select void_fee_payment($1,'Entered twice')`, [id]);
    const n = await inbox(s1, "payment_voided");
    expect(n).toHaveLength(1);
    expect(n[0].body).toBe("Entered twice");
  });

  it("cancelling a fee does not send a rejection for the proofs it clears", async () => {
    // A fee that already has approved payments is kept, so use a fresh one with nothing paid.
    await q(owner, `select create_fees(p_academy=>$1,p_title=>'Trip fee',p_amount_paisa=>30000,p_due_on=>$2,p_students=>array['${s1}']::uuid[])`, [academy, day(20)]);
    const tripFee = (await su(`select id, charge_id from student_fees where title='Trip fee'`))[0];
    const id = (await q(s1, `select submit_fee_payment($1,5000,'jazzcash','NTF-1003',$2) id`, [tripFee.id, await proof(s1, "c.png")]))[0].id;
    await q(owner, `select cancel_charge($1,$2,'Closed')`, [academy, tripFee.charge_id]);
    expect((await su(`select status from fee_payments where id=$1`, [id]))[0].status).toBe("rejected");
    expect(await inbox(s1, "payment_rejected")).toHaveLength(1);
  });
});

describe("admissions", () => {
  let id: string;
  it("a new request tells whoever handles admissions", async () => {
    id = (await su(`insert into admissions (academy_id,user_id,full_name,phone,course_id) values ($1,$2,'Hamza Ali','0300 1234567',$3) returning id`, [academy, outsider, course]))[0].id;
    for (const u of [owner, fullAdmin, admissionsHelper]) {
      const n = await inbox(u, "admission_new");
      expect(n, String(u)).toHaveLength(1);
      expect(n[0]).toMatchObject({ title: "New admission request from Hamza Ali", body: "Sarf Basics", link: "/academy/notify-academy/admissions" });
    }
    for (const u of [feesHelper, classesHelper, teacher, s1, outsider]) expect(await inbox(u, "admission_new"), String(u)).toHaveLength(0);
  });

  it("each decision tells the applicant, with an email", async () => {
    await su(`update admissions set status='contacted' where id=$1`, [id]);
    await su(`update admissions set staff_note='Called back' where id=$1`, [id]);
    await su(`update admissions set status='approved' where id=$1`, [id]);
    const n = await inbox(outsider, "admission_decision");
    expect(n.map((x) => x.params.status)).toEqual(["contacted", "approved"]);
    expect(n[1]).toMatchObject({ title: "Your admission was approved", link: "/learn" });
    expect(n[0].link).toBe("/learn/notifications");
    expect(await emails(outsider, "admission_decision")).toHaveLength(2);
  });

  it("a rejection says so plainly", async () => {
    const id2 = (await su(`insert into admissions (academy_id,user_id,full_name,phone) values ($1,$2,'Bilal Khan','0300 7654321') returning id`, [academy, s3]))[0].id;
    await su(`update admissions set status='rejected' where id=$1`, [id2]);
    expect((await inbox(s3, "admission_decision")).map((x) => x.title)).toEqual(["Your admission request was not accepted"]);
  });
});

describe("the inbox", () => {
  it("shows a person only their own messages, newest first, with the academy name", async () => {
    const mine = await q(s1, `select * from my_notifications(100)`);
    expect(mine.length).toBeGreaterThan(5);
    const own = new Set((await inbox(s1)).map((x) => x.id));
    expect(mine.every((x) => own.has(x.id))).toBe(true);
    expect(mine.every((x) => x.academy_name === "Notify Academy" && x.academy_slug === "notify-academy")).toBe(true);
    const times = mine.map((x) => new Date(x.created_at).getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(await failure(null, `select * from my_notifications()`)).toMatch(/permission denied/);
  });

  it("pages with a limit and a before time", async () => {
    const page = await q(s1, `select * from my_notifications(2)`);
    expect(page).toHaveLength(2);
    expect((await q(s1, `select * from my_notifications(1000)`)).length).toBeLessThanOrEqual(100);
    const older = await q(s1, `select * from my_notifications(100,$1)`, [new Date(new Date(page[1].created_at).getTime() - 1).toISOString()]);
    expect(older.every((x) => new Date(x.created_at) < new Date(page[1].created_at))).toBe(true);
  });

  it("counts unread messages, per academy if asked", async () => {
    const all = (await q(s1, `select my_unread_count() n`))[0].n;
    expect(all).toBeGreaterThan(5);
    expect((await q(s1, `select my_unread_count($1) n`, [academy]))[0].n).toBe(all);
    expect((await q(s1, `select my_unread_count($1) n`, [other]))[0].n).toBe(0);
  });

  it("marks some, then all, read, and only the caller's own", async () => {
    const mine = await q(s1, `select id from my_notifications(100)`);
    const ids = mine.slice(0, 2).map((x) => x.id);
    expect((await q(s1, `select mark_notifications_read(array['${ids[0]}','${ids[1]}']::uuid[]) n`))[0].n).toBe(2);
    expect((await q(s1, `select mark_notifications_read(array['${ids[0]}']::uuid[]) n`))[0].n).toBe(0);
    const theirs = (await inbox(s2))[0].id;
    expect((await q(s1, `select mark_notifications_read(array['${theirs}']::uuid[]) n`))[0].n).toBe(0);
    expect((await su(`select read_at from notifications where id=$1`, [theirs]))[0].read_at).toBeNull();
    const rest = (await q(s1, `select mark_notifications_read() n`))[0].n;
    expect(rest).toBe(mine.length - 2);
    expect((await q(s1, `select my_unread_count() n`))[0].n).toBe(0);
    expect(await failure(null, `select mark_notifications_read()`)).toMatch(/permission denied/);
  });

  it("cannot be read or written directly by anyone else", async () => {
    expect((await q(s2, `select user_id from notifications`)).every((x) => x.user_id === s2)).toBe(true);
    expect(await q(owner, `select id from notifications where user_id=$1`, [s1])).toHaveLength(0);
    expect(await failure(s1, `insert into notifications (user_id,kind,title) values ('${s1}','general','Forged')`)).toMatch(/permission denied/);
    expect(await failure(s1, `update notifications set read_at=null`)).toMatch(/permission denied/);
    expect(await failure(s1, `delete from notifications`)).toMatch(/permission denied/);
    expect(await failure(owner, `select * from email_outbox`)).toMatch(/permission denied/);
    expect(await failure(s1, `select notify_users('${academy}', array['${s1}']::uuid[], 'general', 'Forged')`)).toMatch(/permission denied/);
  });
});

describe("the email queue", () => {
  it("is taken in batches with the academy's branding and the person's language", async () => {
    await su(`update profiles set preferred_locale='ur-pk' where id=$1`, [s1]);
    const claimed = await su(`select * from claim_emails(5)`);
    expect(claimed.length).toBe(5);
    expect(claimed.every((x) => x.attempts === 1)).toBe(true);
    const one = claimed.find((x) => x.user_id === s1) ?? claimed[0];
    expect(one).toMatchObject({ academy_name: "Notify Academy", academy_slug: "notify-academy", academy_color: "#0e5a43", academy_contact: "office@notify.test" });
    const mine = claimed.filter((x) => x.user_id === s1);
    if (mine.length) expect(mine.every((x) => x.locale === "ur-pk")).toBe(true);
    expect((await su(`select count(*)::int n from email_outbox where status='sending'`))[0].n).toBe(5);
  });

  it("never hands the same email to two workers", async () => {
    const before = (await su(`select count(*)::int n from email_outbox where status='queued'`))[0].n;
    const first = await su(`select id from claim_emails(1000)`);
    expect(first.length).toBeLessThanOrEqual(100);
    expect(first.length).toBe(Math.min(before, 100));
    const second = await su(`select id from claim_emails(1000)`);
    const ids = new Set(first.map((x) => x.id));
    expect(second.some((x) => ids.has(x.id))).toBe(false);
  });

  it("marks an email sent, or retries it later, and gives up after four tries", async () => {
    const id = (await su(`select id from email_outbox where status='sending' limit 1`))[0].id;
    await su(`select finish_email($1,true)`, [id]);
    expect(await su(`select status, sent_at is not null s from email_outbox where id=$1`, [id])).toEqual([{ status: "sent", s: true }]);
    const id2 = (await su(`select id from email_outbox where status='sending' limit 1`))[0].id;
    await su(`select finish_email($1,false,'Mailbox full')`, [id2]);
    const r1 = (await su(`select status, last_error, send_after > now() + interval '9 minutes' later from email_outbox where id=$1`, [id2]))[0];
    expect(r1).toMatchObject({ status: "queued", last_error: "Mailbox full", later: true });
    await su(`update email_outbox set attempts=4, status='sending' where id=$1`, [id2]);
    await su(`select finish_email($1,false,'Still failing')`, [id2]);
    expect((await su(`select status from email_outbox where id=$1`, [id2]))[0].status).toBe("failed");
    await su(`select finish_email(gen_random_uuid(), true)`);
  });

  it("takes back an email that was claimed ten minutes ago and never finished", async () => {
    const id = (await su(`select id from email_outbox where status='sending' limit 1`))[0].id;
    expect(((await su(`select id from claim_emails(100)`)).some((x) => x.id === id))).toBe(false);
    await su(`update email_outbox set claimed_at = now() - interval '11 minutes' where id=$1`, [id]);
    const again = await su(`select id, attempts from claim_emails(100)`);
    expect(again.find((x) => x.id === id)).toMatchObject({ attempts: 2 });
  });

  it("is for service jobs only", async () => {
    for (const u of [owner, s1, null]) {
      expect(await failure(u, `select * from claim_emails()`), String(u)).toMatch(/permission denied/);
      expect(await failure(u, `select finish_email(gen_random_uuid(), true)`), String(u)).toMatch(/permission denied/);
      expect(await failure(u, `select prune_notifications()`), String(u)).toMatch(/permission denied/);
    }
  });

  it("shows the academy how its emails are doing, without addresses, and lets it retry failures", async () => {
    const st = (await q(owner, `select email_queue_status($1) s`, [academy]))[0].s;
    expect(Object.keys(st).sort()).toEqual(["failed", "last_error", "queued", "sent"]);
    expect(st.failed).toBe(1);
    expect(st.last_error).toBe("Still failing");
    expect(st.sent).toBe(1);
    expect(JSON.stringify(st)).not.toMatch(/@/);
    for (const u of [feesHelper, teacher, s1, otherOwner]) expect(await failure(u, `select email_queue_status($1)`, [academy]), String(u)).toMatch(/Not allowed/);
    expect((await q(fullAdmin, `select retry_failed_emails($1) n`, [academy]))[0].n).toBe(1);
    expect((await su(`select status, attempts from email_outbox where last_error is null and status='queued' and attempts=0 limit 1`)).length).toBe(1);
    expect(await failure(feesHelper, `select retry_failed_emails($1)`, [academy])).toMatch(/Not allowed/);
  });

  it("clears out old sent mail and old messages", async () => {
    await su(`update email_outbox set created_at = now() - interval '90 days' where status='sent'`);
    await su(`update notifications set created_at = now() - interval '200 days' where id=(select id from notifications limit 1)`);
    expect((await su(`select prune_notifications() n`))[0].n).toBe(2);
  });
});

describe("other academies", () => {
  it("never see or trigger anything from this one", async () => {
    expect(await inbox(otherOwner)).toHaveLength(0);
    expect((await q(outsider, `select my_unread_count($1) n`, [academy]))[0].n).toBeGreaterThan(0);
    expect((await q(outsider, `select * from my_notifications(100)`)).every((x) => x.academy_id === academy)).toBe(true);
  });
});
