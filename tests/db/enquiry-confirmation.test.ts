import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 55: a visitor who sends a request and gives an email address gets one confirmation email, queued in the outbox. These tests
// pin what the email may and may not say, because anyone can type any address into a public form.

let db: Db;
let owner: string, admissions: string, visitor: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];

const TRIAL = [
  "FREE TRIAL REQUEST",
  "Learner: My child, age 9",
  "Learner gender: Female",
  "Level: Beginner",
  "Wants: Quran with Tajweed, One-to-one",
  "Teacher: Female",
  "Time zone: United States, Eastern (New York)",
  "Days: Mon, Wed",
  "Times: After school, 4 to 6; Evening, 6 to 9",
  "Note: Please call my husband on 0300 1234567 after maghrib.",
].join("\n");

const ask = (over: Partial<Record<"name" | "phone" | "email" | "message", string | null>> = {}) => {
  const v = { name: "Aisha Khan", phone: null, email: "aisha@example.com", message: TRIAL, ...over };
  return q(null, `select submit_enquiry('confirm-academy',$1,$2,$3,$4,null) r`, [v.name, v.phone, v.email, v.message]).then((r) => r[0].r as string);
};
const outbox = (to?: string) => su(`select * from email_outbox where kind='enquiry_received' ${to ? "and to_email=$1" : ""} order by created_at, id`, to ? [to] : []);

beforeAll(async () => {
  db = await createDb();
  [owner, admissions, visitor] = await Promise.all(["owner", "admissions", "visitor"].map((n) => newUser(db, n)));
  const academy = (await q(owner, `select register_academy('Confirm Academy','confirm-academy') r`))[0].r;
  await db.exec(`update academies set status='active' where slug='confirm-academy'`);
  await db.query(`insert into memberships (academy_id,user_id,role,scopes) values ($1,$2,'academy_admin',array['admissions'])`, [academy, admissions]);
});

describe("the confirmation to the person who sent the request", () => {
  it("queues one email to the address they typed, for a free trial request, with a plain subject and their own answers", async () => {
    const id = await ask();
    const rows = await outbox("aisha@example.com");
    expect(rows).toHaveLength(1);
    const r = rows[0];
    expect(r).toMatchObject({ kind: "enquiry_received", status: "queued", user_id: null, link: null, subject: "We have your free trial request" });
    expect(r.academy_id).toBeTruthy();
    expect(r.params).toMatchObject({ enquiry: id, asked: "trial" });
    expect(new Date(r.params.expires_at).getTime()).toBeGreaterThan(Date.now() + 40 * 3600_000);
    expect(r.body).toMatch(/^Assalamu alaikum Aisha Khan,\n\nThank you for asking about a free trial lesson with Confirm Academy\./);
    expect(r.body).toContain("What you told us:\nWants: Quran with Tajweed, One-to-one\nTime zone: United States, Eastern (New York)\nDays: Mon, Wed\nTimes: After school, 4 to 6; Evening, 6 to 9");
    expect(r.body.length).toBeLessThanOrEqual(600);
  });

  it("never copies the free-text note, the learner's other answers or the phone number into the email", async () => {
    const [r] = await outbox("aisha@example.com");
    expect(r.body).not.toMatch(/husband|maghrib|0300|Note:|Learner|Teacher|Level/);
  });

  it("says enrollment for an enrollment request and 'message' for a contact-form question, and copies no question text", async () => {
    await ask({ email: "enroll@example.com", message: TRIAL.replace("FREE TRIAL REQUEST", "ENROLLMENT REQUEST") });
    const [e] = await outbox("enroll@example.com");
    expect(e.subject).toBe("We have your enrollment request");
    expect(e.params.asked).toBe("enroll");
    expect(e.body).toMatch(/the fee in your currency/);

    await ask({ email: "question@example.com", message: "QUESTION\nWhat is the fee? Please write to evil@example.org or visit http://evil.example." });
    const [qn] = await outbox("question@example.com");
    expect(qn.subject).toBe("We have your message");
    expect(qn.params.asked).toBe("question");
    expect(qn.body).not.toMatch(/evil|fee\?|http/);
    expect(qn.body).not.toContain("What you told us");
  });

  it("queues nothing when only a phone number was given", async () => {
    const before = (await outbox()).length;
    await ask({ email: null, phone: "0300 1234567" });
    expect(await outbox()).toHaveLength(before);
  });

  it("leaves the name out of the greeting when it is not a plain name, so the greeting cannot carry a message", async () => {
    await ask({ email: "odd@example.com", name: "Your account is locked, visit evil.example now" });
    const [r] = await outbox("odd@example.com");
    expect(r.body.startsWith("Assalamu alaikum,\n\nThank you")).toBe(true);
    expect(r.body).not.toMatch(/locked|evil/);
  });

  it("strips anything that could make a link or an address from the four answers, and keeps the email inside 600 characters", async () => {
    const message = [
      "FREE TRIAL REQUEST",
      "Wants: Pay at http://evil.example/pay or mail pay@evil.example now, One-to-one " + "x".repeat(300),
      "Time zone: " + "Europe ".repeat(40),
      "Days: Mon",
      "Times: Evening, 6 to 9",
    ].join("\n");
    await ask({ email: "long@example.com", message });
    const [r] = await outbox("long@example.com");
    expect(r.body.length).toBeLessThanOrEqual(600);
    expect(r.body).not.toMatch(/pay@evil|evil\.example|:\/\//);
    expect(r.body).toContain("Days: Mon");
    expect(r.body).toContain("Times: Evening, 6 to 9");
    for (const line of r.body.split("\n").filter((l: string) => /^(Wants|Time zone|Days|Times): /.test(l))) {
      expect(line.length).toBeLessThanOrEqual(112);
      expect(line.slice(line.indexOf(": ") + 2)).not.toMatch(/[:/@.]/);
    }
  });

  it("is also queued for a signed-in visitor, to the address they typed rather than to their account", async () => {
    await q(visitor, `select submit_enquiry('confirm-academy','Visitor Person',null,'typed@example.com','QUESTION\nHello there, is this open?',null)`);
    const [r] = await outbox("typed@example.com");
    expect(r.user_id).toBeNull();
  });

  it("does not change what staff get: the in-app notice stays, and no email is queued for them", async () => {
    const notices = await su(`select user_id from notifications where kind='enquiry_new' and user_id=$1`, [admissions]);
    expect(notices.length).toBeGreaterThan(0);
    const staffMail = await su(`select 1 from email_outbox where user_id=$1`, [admissions]);
    expect(staffMail).toHaveLength(0);
  });

  it("is locked: nobody can call the trigger function or read the outbox from the website", async () => {
    for (const who of [null, visitor]) {
      await expect(q(who, `select public.queue_enquiry_confirmation()`)).rejects.toThrow();
      await expect(q(who, `select * from email_outbox`)).rejects.toThrow();
    }
  });

  it("never stops the request itself: a request still saves when the confirmation cannot be built", async () => {
    await db.exec(`alter table public.email_outbox add constraint tmp_block check (kind <> 'enquiry_received') not valid`);
    try {
      const before = (await su(`select count(*)::int c from enquiries`))[0].c;
      await ask({ email: "blocked@example.com" });
      expect((await su(`select count(*)::int c from enquiries`))[0].c).toBe(before + 1);
      expect(await outbox("blocked@example.com")).toHaveLength(0);
    } finally {
      await db.exec(`alter table public.email_outbox drop constraint tmp_block`);
    }
  });
});

// Migration 56: the website sends one request's confirmation straight away by claiming it by the request's own id.
describe("claiming one request's confirmation (migration 56)", () => {
  const claim = (id: string) => su(`select * from claim_enquiry_confirmation($1::uuid)`, [id]);
  const rowOf = (id: string) => su(`select * from email_outbox where kind='enquiry_received' and params->>'enquiry'=$1`, [id]).then((r) => r[0]);

  it("takes only that request's confirmation, in the shape the sender needs, and marks it as being sent", async () => {
    await ask({ email: "old1@example.com" });
    await ask({ email: "old2@example.com" });
    const id = await ask({ email: "direct@example.com" });
    await ask({ email: "later@example.com" });

    const got = await claim(id);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ kind: "enquiry_received", to_email: "direct@example.com", subject: "We have your free trial request", attempts: 1, academy_name: "Confirm Academy", user_id: null, locale: "en-pk" });
    expect(got[0].params).toMatchObject({ enquiry: id, asked: "trial" });
    expect(got[0].body).toMatch(/^Assalamu alaikum Aisha Khan,/);

    expect(await rowOf(id)).toMatchObject({ status: "sending", attempts: 1 });
    expect(await rowOf(id).then((r) => r.claimed_at)).toBeTruthy();
    // Older and newer confirmations in the queue are left exactly as they were.
    for (const to of ["old1@example.com", "old2@example.com", "later@example.com"]) {
      expect((await outbox(to))[0], to).toMatchObject({ status: "queued", attempts: 0, claimed_at: null });
    }
  });

  it("hands a confirmation over once only: a second call, or the hourly job, gets nothing of it", async () => {
    const id = await ask({ email: "once@example.com" });
    expect(await claim(id)).toHaveLength(1);
    expect(await claim(id)).toHaveLength(0);
    expect((await su(`select id from claim_emails(100)`)).some((r) => r.to_email === "once@example.com")).toBe(false);
  });

  it("does not take a confirmation that is not due yet, an unknown request, or any other kind of email", async () => {
    const later = await ask({ email: "notyet@example.com" });
    await db.query(`update email_outbox set send_after = now() + interval '1 hour' where params->>'enquiry' = $1`, [later]);
    expect(await claim(later)).toHaveLength(0);
    expect(await rowOf(later)).toMatchObject({ status: "queued", attempts: 0 });

    expect(await claim("11111111-2222-4333-8444-555555555555")).toHaveLength(0);

    const other = await ask({ email: "other-kind@example.com" });
    await db.query(`update email_outbox set kind = 'fee_due' where params->>'enquiry' = $1`, [other]);
    expect(await claim(other)).toHaveLength(0);
  });

  it("puts a failed direct send back in the queue for the hourly job, like any other email", async () => {
    const id = await ask({ email: "retry@example.com" });
    const [r] = await claim(id);
    await su(`select finish_email($1::uuid, false, 'The email service answered 500')`, [r.id]);
    const after = await rowOf(id);
    expect(after).toMatchObject({ status: "queued", attempts: 1 });
    expect(new Date(after.send_after).getTime()).toBeGreaterThan(Date.now() + 5 * 60_000);
    await su(`select finish_email($1::uuid, true)`, [r.id]);
    expect(await rowOf(id)).toMatchObject({ status: "sent" });
  });

  it("is for the website's server only", async () => {
    const id = await ask({ email: "locked@example.com" });
    for (const who of [null, visitor, owner, admissions]) {
      await expect(q(who, `select * from claim_enquiry_confirmation($1::uuid)`, [id])).rejects.toThrow(/permission denied/);
    }
    expect((await su(`select has_function_privilege('service_role','claim_enquiry_confirmation(uuid)','execute') s, has_function_privilege('authenticated','claim_enquiry_confirmation(uuid)','execute') a, has_function_privilege('anon','claim_enquiry_confirmation(uuid)','execute') n`))[0]).toEqual({ s: true, a: false, n: false });
    expect(await rowOf(id)).toMatchObject({ status: "queued" });
  });
});
