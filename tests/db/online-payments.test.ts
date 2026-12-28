import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

let db: Db;
let owner: string, fullAdmin: string, feesHelper: string, classesHelper: string, otherOwner: string;
let s1: string, s2: string, s3: string, s4: string, paused: string, outsider: string;
let academy: string, other: string;
let today: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const row = async (sql: string, params: unknown[] = []) => (await su(sql, params))[0];
/** Runs as the server does when it holds the service key (the webhook route and the redirect step). */
const svc = async (sql: string, params: unknown[] = []) => {
  await db.exec(`set role service_role`);
  try { return (await db.query(sql, params)).rows as any[]; } finally { await db.exec(`reset role`); }
};

let seq = 0;
const eventId = () => `evt_${++seq}_${Math.random().toString(36).slice(2, 8)}`;
const event = (a: Partial<{ academy: string; provider: string; id: string; type: string; intent: string; amount: number | null; ref: string | null; method: string | null; reason: string | null }>) =>
  svc(`select apply_gateway_event($1,$2,$3,$4,$5,$6,$7,$8,$9) r`,
    [a.academy ?? academy, a.provider ?? "sandbox", a.id ?? eventId(), a.type ?? "paid", a.intent, a.amount === undefined ? null : a.amount, a.ref === undefined ? null : a.ref, a.method === undefined ? null : a.method, a.reason ?? null])
    .then((r) => r[0].r as { outcome: string; intent?: string; payment?: string });

let titleNo = 0;
/** A fresh fee of Rs 1,000 for a student, with its own title so the "same fee twice" rule never gets in the way. */
const newFee = async (student: string, amount = 100000, title = `Tuition ${++titleNo}`) => {
  await q(owner, `select create_fees(p_academy=>$1,p_title=>$2,p_amount_paisa=>$3,p_due_on=>$4,p_students=>array[$5]::uuid[])`, [academy, title, amount, today, student]);
  return (await row(`select id from student_fees where student_id=$1 and title=$2`, [student, title])).id as string;
};
const start = (user: string | null, fee: string, amount: number) => q(user, `select start_online_payment($1,$2) r`, [fee, amount]).then((r) => r[0].r as { intent_id: string; provider: string; mode: string; amount_paisa: number });
/** Starts an attempt, then ages it past the hourly limit so busy tests do not trip the rate limit (that has its own test). */
const intent = async (user: string, fee: string, amount: number) => {
  const id = (await start(user, fee, amount)).intent_id;
  await su(`update payment_intents set created_at = now() - interval '3 hours' where id=$1`, [id]);
  return id;
};
const status = async (id: string) => (await row(`select status, note, payment_id from payment_intents where id=$1`, [id])) as { status: string; note: string | null; payment_id: string | null };
const balance = async (fee: string) => Number((await row(`select balance_paisa from fee_rows($1) where fee_id=$2`, [academy, fee])).balance_paisa);
const kinds = async (user: string) => (await su(`select kind, title from notifications where user_id=$1 order by created_at`, [user])) as { kind: string; title: string }[];

beforeAll(async () => {
  db = await createDb();
  [owner, fullAdmin, feesHelper, classesHelper, otherOwner, s1, s2, s3, s4, paused, outsider] = await Promise.all(
    ["owner", "fullAdmin", "feesHelper", "classesHelper", "otherOwner", "s1", "s2", "s3", "s4", "paused", "outsider"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Online Academy','online-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Online','other-online') r`))[0].r;
  await db.exec(`update academies set status='active'`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values
       ($1,$2,'academy_admin',null), ($1,$3,'academy_admin',array['fees']), ($1,$4,'academy_admin',array['classes']),
       ($1,$5,'student',null), ($1,$6,'student',null), ($1,$7,'student',null), ($1,$8,'student',null), ($9,$10,'student',null)`,
    [academy, fullAdmin, feesHelper, classesHelper, s1, s2, s3, s4, other, outsider],
  );
  await db.query(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student','suspended')`, [academy, paused]);
  today = (await su(`select local_today()::text d`))[0].d;
});

describe("switching online payment on", () => {
  it("starts switched off, and a student is told so", async () => {
    expect(await q(s1, `select online_payment_status($1) r`, [academy])).toEqual([{ r: null }]);
    expect(await failure(s1, `select start_online_payment($1,100000)`, [await newFee(s1)])).toMatch(/does not take online payments/);
  });

  it("only the owner can save the setup", async () => {
    expect(await failure(owner, `select save_gateway($1,'sandbox',true,'test','shop-1')`, [academy])).toBeNull();
    for (const u of [fullAdmin, feesHelper, classesHelper, s1, otherOwner]) {
      expect(await failure(u, `select save_gateway($1,'sandbox',true,'test',null)`, [academy]), String(u)).toMatch(/Only the academy owner|not allowed|owner/i);
    }
    expect(await failure(null, `select save_gateway($1,'sandbox',true,'test',null)`, [academy])).toMatch(/permission denied/);
  });

  it("refuses an unknown gateway, a bad mode, and live mode for the test gateway", async () => {
    expect(await failure(owner, `select save_gateway($1,'safepay',true,'live',null)`, [academy])).toMatch(/Choose a payment gateway/);
    expect(await failure(owner, `select save_gateway($1,'sandbox',true,'sometimes',null)`, [academy])).toMatch(/test or live/);
    expect(await failure(owner, `select save_gateway($1,'sandbox',true,'live',null)`, [academy])).toMatch(/only runs in test mode/);
    expect(await failure(owner, `select save_gateway($1,'sandbox',null,'test',null)`, [academy])).toMatch(/Choose whether/);
    expect(await failure(owner, `select save_gateway($1,'sandbox',true,'test',$2)`, [academy, "x".repeat(81)])).toMatch(/under 80/);
  });

  it("is on for the academy's students once saved, and for nobody else", async () => {
    await q(owner, `select save_gateway($1,'sandbox',true,'test','shop-1')`, [academy]);
    expect(await q(s1, `select online_payment_status($1) r`, [academy])).toEqual([{ r: { provider: "sandbox", mode: "test" } }]);
    expect((await q(feesHelper, `select online_payment_status($1) r`, [academy]))[0].r).toMatchObject({ provider: "sandbox" });
    expect(await q(outsider, `select online_payment_status($1) r`, [academy])).toEqual([{ r: null }]);
    expect(await q(classesHelper, `select online_payment_status($1) r`, [academy])).toEqual([{ r: null }]);
    expect(await q(paused, `select online_payment_status($1) r`, [academy])).toEqual([{ r: null }]);
  });

  it("switching it off hides it again", async () => {
    await q(owner, `select save_gateway($1,'sandbox',false,'test',null)`, [academy]);
    expect(await q(s1, `select online_payment_status($1) r`, [academy])).toEqual([{ r: null }]);
    await q(owner, `select save_gateway($1,'sandbox',true,'test','shop-1')`, [academy]);
  });

  it("shows the fee staff the setup but never the secret", async () => {
    const g = (await q(feesHelper, `select get_gateway($1) r`, [academy]))[0].r;
    expect(g).toEqual({ provider: "sandbox", enabled: true, mode: "test", merchant_ref: "shop-1" });
    expect(JSON.stringify(g)).not.toMatch(/secret/i);
    for (const u of [classesHelper, s1, otherOwner]) expect(await failure(u, `select get_gateway($1)`, [academy]), String(u)).toMatch(/Not allowed/);
    expect(await failure(s1, `select webhook_secret from academy_gateways`)).toMatch(/permission denied/);
    expect(await failure(owner, `select webhook_secret from academy_gateways`)).toMatch(/permission denied/);
    expect((await row(`select char_length(webhook_secret) n from academy_gateways where academy_id=$1`, [academy])).n).toBe(64);
  });

  it("records who changed it", async () => {
    const a = await row(`select action, details from audit_logs where academy_id=$1 and action='gateway.saved' order by id desc limit 1`, [academy]);
    expect(a.details).toMatchObject({ provider: "sandbox", enabled: true, mode: "test" });
    expect(JSON.stringify(a.details)).not.toMatch(/secret/i);
  });

  it("an academy that never set it up has nothing to show", async () => {
    expect(await q(otherOwner, `select get_gateway($1) r`, [other])).toEqual([{ r: null }]);
  });
});

describe("starting a payment", () => {
  it("records an intent for the student's own fee, with the provider the academy chose", async () => {
    const fee = await newFee(s1);
    const r = await start(s1, fee, 40000);
    expect(r).toMatchObject({ provider: "sandbox", mode: "test", amount_paisa: 40000 });
    expect(await status(r.intent_id)).toMatchObject({ status: "created", payment_id: null });
  });

  it("refuses a fee that is not theirs, a stranger, a paused student and a signed-out visitor", async () => {
    const fee = await newFee(s1);
    expect(await failure(s2, `select start_online_payment($1,100000)`, [fee])).toMatch(/Fee not found/);
    expect(await failure(outsider, `select start_online_payment($1,100000)`, [fee])).toMatch(/Fee not found/);
    expect(await failure(owner, `select start_online_payment($1,100000)`, [fee])).toMatch(/Fee not found/);
    expect(await failure(null, `select start_online_payment($1,100000)`, [fee])).toMatch(/permission denied/);
    const f = (await su(`insert into student_fees (academy_id,charge_id,student_id,title,amount_paisa,due_on) values ($1,gen_random_uuid(),$2,'Paused fee',100000,$3) returning id`, [academy, paused, today]))[0].id;
    expect(await failure(paused, `select start_online_payment($1,100000)`, [f])).toMatch(/not active/);
  });

  it("only takes an amount that is owed", async () => {
    const fee = await newFee(s1);
    expect(await failure(s1, `select start_online_payment($1,99)`, [fee])).toMatch(/at least \$1/);
    expect(await failure(s1, `select start_online_payment($1,null)`, [fee])).toMatch(/at least \$1/);
    expect(await failure(s1, `select start_online_payment($1,100001)`, [fee])).toMatch(/Only \$1,000 is still to pay/);
    expect(await failure(s1, `select start_online_payment($1,100000)`, [fee])).toBeNull();
  });

  it("counts what is already paid and what is waiting for approval", async () => {
    const fee = await newFee(s1);
    await q(owner, `select record_fee_payment($1,30000,'cash',null,null,null)`, [fee]);
    expect(await failure(s1, `select start_online_payment($1,70001)`, [fee])).toMatch(/Only \$700 is still to pay/);
    await su(`insert into fee_payments (academy_id,fee_id,student_id,amount_paisa,method,reference,status,source,proof_path)
              values ($1,$2,$3,20000,'bank_transfer','PENDING-1','pending','student','x/y/z')`, [academy, fee, s1]);
    expect(await failure(s1, `select start_online_payment($1,50001)`, [fee])).toMatch(/Only \$500 is still to pay/);
    expect(await failure(s1, `select start_online_payment($1,50000)`, [fee])).toBeNull();
  });

  it("refuses a fee that is already settled or cancelled", async () => {
    const paid = await newFee(s1);
    await q(owner, `select record_fee_payment($1,100000,'cash',null,null,null)`, [paid]);
    expect(await failure(s1, `select start_online_payment($1,100)`, [paid])).toMatch(/nothing left to pay/);
    const gone = await newFee(s1);
    const charge = (await row(`select charge_id from student_fees where id=$1`, [gone])).charge_id;
    await q(owner, `select cancel_charge($1,$2,null)`, [academy, charge]);
    expect(await failure(s1, `select start_online_payment($1,100000)`, [gone])).toMatch(/was cancelled/);
  });

  it("a new attempt replaces the unfinished one", async () => {
    const fee = await newFee(s1);
    const first = await intent(s1, fee, 50000);
    const second = await intent(s1, fee, 60000);
    expect((await status(first)).status).toBe("expired");
    expect((await status(second)).status).toBe("created");
  });

  it("limits how many attempts one student can make in an hour", async () => {
    const fee = await newFee(s3);
    for (let n = 0; n < 10; n++) await start(s3, fee, 10000);
    expect(await failure(s3, `select start_online_payment($1,10000)`, [fee])).toMatch(/Too many payment attempts/);
    // An hour later they can try again; later tests rely on that.
    await su(`update payment_intents set created_at = now() - interval '3 hours' where student_id=$1`, [s3]);
    expect(await failure(s3, `select start_online_payment($1,10000)`, [fee])).toBeNull();
    await su(`update payment_intents set created_at = now() - interval '3 hours' where student_id=$1`, [s3]);
  });

  it("the server notes where the student was sent, once", async () => {
    const fee = await newFee(s2);
    const id = await intent(s2, fee, 100000);
    await svc(`select mark_intent_redirected($1,'sbx_session_1')`, [id]);
    expect(await row(`select status, provider_ref from payment_intents where id=$1`, [id])).toEqual({ status: "redirected", provider_ref: "sbx_session_1" });
    await svc(`select mark_intent_redirected($1,'other_ref')`, [id]);
    expect((await row(`select provider_ref from payment_intents where id=$1`, [id])).provider_ref).toBe("sbx_session_1");
  });
});

describe("a payment confirmed by the gateway", () => {
  it("is approved on its own with a receipt, and the student is told", async () => {
    const fee = await newFee(s2);
    const id = await intent(s2, fee, 100000);
    const before = (await kinds(s2)).length;
    const r = await event({ intent: id, amount: 100000, ref: "SBX-ABC123", method: "card" });
    expect(r.outcome).toBe("paid");
    const p = await row(`select * from fee_payments where id=$1`, [r.payment]);
    expect(p).toMatchObject({ status: "approved", source: "gateway", method: "card", reference: "SBX-ABC123", amount_paisa: 100000, student_id: s2, fee_id: fee, academy_id: academy });
    expect(p.receipt_no).toMatch(/^R-\d{5}$/);
    expect(p.decided_by).toBeNull();
    expect(p.note).toMatch(/Test payment/);
    expect(await status(id)).toMatchObject({ status: "paid", payment_id: r.payment });
    expect(await balance(fee)).toBe(0);
    expect((await row(`select state from fee_rows($1) where fee_id=$2`, [academy, fee])).state).toBe("paid");
    const k = await kinds(s2);
    expect(k.length).toBe(before + 1);
    expect(k.at(-1)).toMatchObject({ kind: "payment_received" });
  });

  it("gives the student a receipt they can open", async () => {
    const pay = await row(`select p.id from fee_payments p where p.student_id=$1 and p.source='gateway' limit 1`, [s2]);
    const rc = (await q(s2, `select get_receipt($1) r`, [pay.id]))[0].r;
    expect(rc).toMatchObject({ status: "approved", amount_paisa: 100000, method: "card", reference: "SBX-ABC123", received_by: null });
    expect(await failure(s1, `select get_receipt($1)`, [pay.id])).toMatch(/Receipt not found/);
    expect((await q(feesHelper, `select get_receipt($1) r`, [pay.id]))[0].r.receipt_no).toBe(rc.receipt_no);
  });

  it("uses the same receipt numbers as cash payments", async () => {
    const fee = await newFee(s4);
    const cash = await row(`select receipt_no from fee_payments where id=$1`, [(await q(owner, `select record_fee_payment($1,10000,'cash',null,null,null) id`, [fee]))[0].id]);
    const id = await intent(s4, fee, 20000);
    const r = await event({ intent: id, amount: 20000 });
    const next = (await row(`select receipt_no from fee_payments where id=$1`, [r.payment])).receipt_no as string;
    expect(Number(next.split("-")[1])).toBe(Number((cash.receipt_no as string).split("-")[1]) + 1);
  });

  it("pays part of a fee and leaves the rest owing", async () => {
    const fee = await newFee(s4);
    const id = await intent(s4, fee, 25000);
    expect((await event({ intent: id, amount: 25000 })).outcome).toBe("paid");
    expect(await balance(fee)).toBe(75000);
  });

  it("is applied only once, however often the gateway repeats itself", async () => {
    const fee = await newFee(s4);
    const id = await intent(s4, fee, 100000);
    const e = eventId();
    expect((await event({ id: e, intent: id, amount: 100000, ref: "SBX-ONCE01" })).outcome).toBe("paid");
    expect((await event({ id: e, intent: id, amount: 100000, ref: "SBX-ONCE01" })).outcome).toBe("duplicate");
    expect((await event({ id: eventId(), intent: id, amount: 100000, ref: "SBX-ONCE01" })).outcome).toBe("already_applied");
    expect((await su(`select id from fee_payments where fee_id=$1 and status='approved'`, [fee])).length).toBe(1);
    expect(await balance(fee)).toBe(0);
  });

  it("makes up a reference when the gateway sends none, or one that is unusable", async () => {
    const fee = await newFee(s4, 200000);
    const a = await intent(s4, fee, 50000);
    const ra = await event({ intent: a, amount: 50000, ref: null });
    const b = await intent(s4, fee, 50000);
    const rb = await event({ intent: b, amount: 50000, ref: "x" });
    for (const r of [ra, rb]) expect((await row(`select reference from fee_payments where id=$1`, [r.payment])).reference).toMatch(/^ONL-[0-9A-F]{12}$/);
  });

  it("maps a method it does not know to 'other'", async () => {
    const fee = await newFee(s4, 300000);
    const a = await intent(s4, fee, 100000);
    const ra = await event({ intent: a, amount: 100000, method: "crypto" });
    const b = await intent(s4, fee, 100000);
    const rb = await event({ intent: b, amount: 100000, method: "jazzcash" });
    expect((await row(`select method from fee_payments where id=$1`, [ra.payment])).method).toBe("other");
    expect((await row(`select method from fee_payments where id=$1`, [rb.payment])).method).toBe("jazzcash");
  });

  it("applies money that arrives late for an attempt that was replaced or marked failed", async () => {
    const fee = await newFee(s4, 100000);
    const old = await intent(s4, fee, 40000);
    await intent(s4, fee, 40000);
    expect((await status(old)).status).toBe("expired");
    expect((await event({ intent: old, amount: 40000 })).outcome).toBe("paid");
    const failed = await intent(s4, fee, 10000);
    expect((await event({ type: "failed", intent: failed, reason: "Card declined" })).outcome).toBe("failed");
    expect((await status(failed)).note).toBe("Card declined");
    expect((await event({ intent: failed, amount: 10000 })).outcome).toBe("paid");
    expect(await balance(fee)).toBe(50000);
  });
});

describe("a confirmation that cannot be applied", () => {
  const staffInbox = async () => (await su(`select user_id from notifications where kind='general' and title like 'An online payment needs%'`)).map((r) => r.user_id as string);

  it("goes to review when the amount differs, and records nothing", async () => {
    const fee = await newFee(s2);
    const id = await intent(s2, fee, 100000);
    const r = await event({ intent: id, amount: 90000 });
    expect(r.outcome).toBe("amount_mismatch");
    expect(await status(id)).toMatchObject({ status: "review", payment_id: null });
    expect((await status(id)).note).toMatch(/Rs 900 but Rs 1,000 was asked for/);
    expect((await su(`select 1 from fee_payments where fee_id=$1`, [fee])).length).toBe(0);
    expect((await event({ intent: await intent(s2, await newFee(s2), 100000), amount: null })).outcome).toBe("amount_mismatch");
  });

  it("tells the people who handle fees, and nobody else", async () => {
    const who = await staffInbox();
    expect(who).toEqual(expect.arrayContaining([owner, fullAdmin, feesHelper]));
    expect(who).not.toContain(classesHelper);
    expect(who).not.toContain(s2);
  });

  it("goes to review when the fee was cancelled first", async () => {
    const fee = await newFee(s2);
    const id = await intent(s2, fee, 100000);
    const charge = (await row(`select charge_id from student_fees where id=$1`, [fee])).charge_id;
    await q(owner, `select cancel_charge($1,$2,null)`, [academy, charge]);
    expect((await event({ intent: id, amount: 100000 })).outcome).toBe("review");
    expect((await status(id)).note).toMatch(/fee had been cancelled/);
  });

  it("goes to review when cash paid the fee in the meantime", async () => {
    const fee = await newFee(s2);
    const id = await intent(s2, fee, 100000);
    await q(owner, `select record_fee_payment($1,100000,'cash',null,null,null)`, [fee]);
    expect((await event({ intent: id, amount: 100000 })).outcome).toBe("review");
    expect((await status(id)).note).toMatch(/already been paid/);
    expect((await su(`select 1 from fee_payments where fee_id=$1 and status='approved'`, [fee])).length).toBe(1);
  });

  it("goes to review when the reference is already on another payment", async () => {
    const f1 = await newFee(s2), f2 = await newFee(s2);
    const a = await intent(s2, f1, 100000), b = await intent(s2, f2, 100000);
    expect((await event({ intent: a, amount: 100000, ref: "SBX-DUP999" })).outcome).toBe("paid");
    expect((await event({ intent: b, amount: 100000, ref: "sbx-dup999" })).outcome).toBe("review");
    expect((await status(b)).note).toMatch(/reference was already recorded/);
  });

  it("is closed by staff who say what they did", async () => {
    const fee = await newFee(s2);
    const id = await intent(s2, fee, 100000);
    await event({ intent: id, amount: 1 });
    expect(await failure(feesHelper, `select resolve_payment_review($1,'  ')`, [id])).toMatch(/Say what you did/);
    for (const u of [classesHelper, s2, otherOwner]) expect(await failure(u, `select resolve_payment_review($1,'Refunded in the gateway')`, [id]), String(u)).toMatch(/Payment not found/);
    expect(await failure(feesHelper, `select resolve_payment_review($1,'Refunded in the gateway')`, [id])).toBeNull();
    expect(await status(id)).toMatchObject({ status: "resolved", note: "Refunded in the gateway" });
    expect(await failure(feesHelper, `select resolve_payment_review($1,'Again please')`, [id])).toMatch(/not waiting for review/);
    expect((await event({ intent: id, amount: 100000 })).outcome).toBe("already_applied");
  });
});

describe("a failed or refunded payment", () => {
  it("a failure leaves the fee untouched", async () => {
    const fee = await newFee(s3, 100000);
    const id = await intent(s3, fee, 50000);
    expect((await event({ type: "failed", intent: id })).outcome).toBe("failed");
    expect(await status(id)).toMatchObject({ status: "failed", note: "The payment was not completed" });
    expect(await balance(fee)).toBe(100000);
    expect((await event({ type: "failed", intent: id })).outcome).toBe("ignored");
  });

  it("a failure message cannot undo a payment that was applied", async () => {
    const fee = await newFee(s4);
    const id = await intent(s4, fee, 100000);
    await event({ intent: id, amount: 100000 });
    expect((await event({ type: "failed", intent: id })).outcome).toBe("ignored");
    expect((await status(id)).status).toBe("paid");
    expect(await balance(fee)).toBe(0);
  });

  it("a refund voids the payment, restores what is owed, and tells the student and staff", async () => {
    const fee = await newFee(s1);
    const id = await intent(s1, fee, 100000);
    const paid = await event({ intent: id, amount: 100000, ref: "SBX-REFUND1" });
    const r = await event({ type: "refunded", intent: id });
    expect(r.outcome).toBe("refunded");
    expect(await row(`select status, reject_reason, receipt_no from fee_payments where id=$1`, [paid.payment])).toMatchObject({ status: "voided", reject_reason: "Refunded through the payment gateway" });
    expect((await status(id)).status).toBe("refunded");
    expect(await balance(fee)).toBe(100000);
    expect((await kinds(s1)).map((k) => k.kind)).toContain("payment_voided");
    expect((await kinds(feesHelper)).some((k) => /was refunded/.test(k.title))).toBe(true);
    // The voided receipt can still be opened, marked void.
    expect((await q(s1, `select get_receipt($1) r`, [paid.payment]))[0].r).toMatchObject({ status: "voided" });
    expect((await event({ type: "refunded", intent: id })).outcome).toBe("ignored");
  });

  it("a refund for a payment that never happened is ignored", async () => {
    const fee = await newFee(s3, 100000);
    const id = await intent(s3, fee, 20000);
    expect((await event({ type: "refunded", intent: id })).outcome).toBe("ignored");
    expect((await status(id)).status).toBe("created");
  });
});

describe("what the server will not accept", () => {
  it("ignores a message about an intent it does not know, or one from another academy", async () => {
    const fee = await newFee(s4);
    const id = await intent(s4, fee, 100000);
    expect((await event({ intent: crypto.randomUUID(), amount: 100000 })).outcome).toBe("unknown_intent");
    expect((await event({ academy: other, intent: id, amount: 100000 })).outcome).toBe("unknown_intent");
    expect((await status(id)).status).toBe("created");
  });

  it("ignores a message from a different gateway than the one the payment was started with", async () => {
    const fee = await newFee(s4);
    const id = await intent(s4, fee, 100000);
    expect((await event({ provider: "payfast", intent: id, amount: 100000 })).outcome).toBe("provider_mismatch");
    expect((await status(id)).status).toBe("created");
    expect((await su(`select 1 from fee_payments where fee_id=$1`, [fee])).length).toBe(0);
  });

  it("rejects malformed messages", async () => {
    const id = crypto.randomUUID();
    const msg = (p: Promise<unknown>) => p.then(() => "ok", (e: Error) => e.message);
    expect(await msg(event({ type: "chargeback", intent: id }))).toMatch(/Unknown event type/);
    expect(await msg(event({ id: "ab", intent: id }))).toMatch(/3 to 120/);
    expect(await msg(event({ provider: "", intent: id }))).toMatch(/needs a provider/);
    expect(await msg(event({ academy: crypto.randomUUID(), intent: id }))).toMatch(/Academy not found/);
  });

  it("remembers every message it received, once each, with what it did", async () => {
    const fee = await newFee(s4);
    const id = await intent(s4, fee, 100000);
    const e = eventId();
    await event({ id: e, intent: id, amount: 100000 });
    await event({ id: e, intent: id, amount: 100000 });
    const rows = await su(`select outcome, intent_id, type from payment_events where academy_id=$1 and event_id=$2`, [academy, e]);
    expect(rows).toEqual([{ outcome: "paid", intent_id: id, type: "paid" }]);
    // The same event ID from another academy's gateway account is a different event.
    expect((await event({ academy: other, id: e, intent: crypto.randomUUID() })).outcome).toBe("unknown_intent");
  });

  it("is reachable only by the server", async () => {
    const p = (fn: string, role: string) => su(`select has_function_privilege('${role}', '${fn}', 'execute') ok`).then((r) => r[0].ok as boolean);
    for (const fn of ["apply_gateway_event(uuid,text,text,text,uuid,integer,text,text,text)", "mark_intent_redirected(uuid,text)"]) {
      expect(await p(fn, "authenticated"), fn).toBe(false);
      expect(await p(fn, "anon"), fn).toBe(false);
      expect(await p(fn, "service_role"), fn).toBe(true);
    }
    expect(await failure(owner, `select apply_gateway_event($1,'sandbox','evt_x1','paid',$2,100,null,null,null)`, [academy, crypto.randomUUID()])).toMatch(/permission denied/);
    expect(await failure(s1, `select mark_intent_redirected($1,'abc')`, [crypto.randomUUID()])).toMatch(/permission denied/);
  });

  it("keeps the event log and the gateway table out of reach of every client", async () => {
    for (const u of [owner, feesHelper, s1, null]) {
      expect(await failure(u, `select * from payment_events`), String(u)).toMatch(/permission denied/);
      expect(await failure(u, `select * from academy_gateways`), String(u)).toMatch(/permission denied/);
      expect(await failure(u, `insert into payment_intents (academy_id,fee_id,student_id,amount_paisa,provider,mode) values (gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),100,'sandbox','test')`), String(u)).toMatch(/permission denied/);
      expect(await failure(u, `update payment_intents set status='paid'`), String(u)).toMatch(/permission denied/);
    }
  });

  it("does not let the fee_payments source take an arbitrary value", async () => {
    const fee = await newFee(s4);
    const bad = await failure(null as any, `select 1`).then(async () => {
      try { await su(`insert into fee_payments (academy_id,fee_id,student_id,amount_paisa,method,status,source,receipt_no) values ($1,$2,$3,100,'other','approved','banana','X-1')`, [academy, fee, s4]); return "ok"; }
      catch (e) { return (e as Error).message; }
    });
    expect(bad).toMatch(/fee_payments_source_check|violates check/);
  });
});

describe("who sees what", () => {
  it("a student sees only their own attempts", async () => {
    const mine = await q(s1, `select student_id from payment_intents`);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((r) => r.student_id === s1)).toBe(true);
    expect(await q(outsider, `select * from payment_intents`)).toHaveLength(0);
  });

  it("fee staff see their academy's attempts with review first; others see none", async () => {
    const list = await q(feesHelper, `select * from list_payment_intents($1)`, [academy]);
    expect(list.length).toBeGreaterThan(5);
    expect(list.every((r) => r.provider === "sandbox")).toBe(true);
    const firstNonReview = list.findIndex((r) => r.status !== "review");
    expect(list.slice(firstNonReview).some((r) => r.status === "review")).toBe(false);
    expect(list[0]).toHaveProperty("student_name");
    const paidOnly = await q(owner, `select * from list_payment_intents($1,'paid')`, [academy]);
    expect(paidOnly.length).toBeGreaterThan(0);
    expect(paidOnly.every((r) => r.status === "paid" && r.receipt_no)).toBe(true);
    for (const u of [classesHelper, s1, otherOwner, outsider]) expect(await failure(u, `select * from list_payment_intents($1)`, [academy]), String(u)).toMatch(/Not allowed/);
    expect(await failure(owner, `select * from list_payment_intents($1,'banana')`, [academy])).toMatch(/Unknown status/);
    expect(await q(otherOwner, `select * from list_payment_intents($1)`, [other])).toHaveLength(0);
  });

  it("the other academy's staff cannot see these attempts", async () => {
    expect(await q(otherOwner, `select * from payment_intents`)).toHaveLength(0);
  });
});
