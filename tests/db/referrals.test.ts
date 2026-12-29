import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 58: refer a family. These tests pin the rules that decide who gets a credit and who does not, because a credit lowers what a
// family owes: the program is off until the owner switches it on, a code that cannot be used never blocks the trial request, both families
// are rewarded once on the new family's first approved payment, a credit is spent on one untouched fee instalment, and nobody sees another
// family's name.

let db: Db;
let owner: string, fullAdmin: string, feesHelper: string, classesHelper: string, otherOwner: string;
let referrer: string, r2: string, r3: string, fam1: string, fam2: string, fam3: string, fam4: string, fam5: string, fam6: string, famR2: string;
let payer: string, bystander: string, lateFam: string, otherStudent: string;
let academy: string, other: string;
let today: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const row = async (sql: string, params: unknown[] = []) => (await su(sql, params))[0];
const day = (n: number) => { const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const arr = (ids: string[]) => `array[${ids.map((i) => `'${i}'`).join(",")}]::uuid[]`;
const msg = (p: Promise<unknown>) => p.then(() => "ok", (e: Error) => e.message);

const setEmail = (id: string, email: string) => su(`update auth.users set email=$2 where id=$1`, [id, email]);
const enable = (on = true, pct = 20, user: string | null = owner) => q(user, `select save_referral_settings($1,$2,$3)`, [academy, on, pct]);
const codeOf = (user: string | null) => q(user, `select my_referral_code($1) c`, [academy]).then((r) => r[0].c as string);
// Sending a request is limited to 30 an hour for the whole academy; push earlier ones back so the tests never hit that limit.
const ask = async (email: string | null, code: string | null, name = "Parent Name") => {
  await su(`update enquiries set created_at = created_at - interval '2 hours'`);
  return (await q(null, `select submit_enquiry_with_referral('referral-academy',$1,null,$2,'I would like a trial for my son.',null,$3) r`, [name, email, code]))[0].r as { id: string; ref: string };
};
const fee = async (student: string, title: string, amount = 100000, extra: Record<string, unknown> = {}) => {
  const x = { discount: 0, n: 1, ...extra };
  await q(owner, `select create_fees(p_academy=>$1,p_title=>$2,p_amount_paisa=>$3,p_due_on=>$4,p_students=>${arr([student])},p_batch=>null,p_course=>null,p_discount_paisa=>$5,p_discount_note=>$6,p_installments=>$7,p_every_months=>1,p_note=>null) r`,
    [academy, title, amount, day(10), x.discount, x.discount ? "Staff discount" : null, x.n]);
  return (await su(`select id from student_fees where student_id=$1 and title=$2 and installment_no=1 and cancelled_at is null`, [student, title]))[0].id as string;
};
const pay = (feeId: string, amount: number) => q(feesHelper, `select record_fee_payment(p_fee=>$1,p_amount_paisa=>$2,p_method=>'cash') id`, [feeId, amount]);
const referralFor = (email: string) => row(`select * from referrals where academy_id=$1 and referred_email=$2 order by created_at desc`, [academy, email]);
const credits = (student: string) => su(`select role, percent from referral_credits where student_id=$1 and academy_id=$2 order by role`, [student, academy]);
const myCredits = (student: string) => q(student, `select * from my_referral_credits($1)`, [academy]);
const useCredit = (user: string | null, feeId: string, creditId: string) => q(user, `select use_referral_credit($1,$2) r`, [feeId, creditId]).then((r) => r[0].r as { discount_paisa: number; percent: number });
const cancelFee = async (feeId: string) => {
  const c = (await row(`select charge_id from student_fees where id=$1`, [feeId])).charge_id;
  await q(owner, `select cancel_charge($1,$2,'mistake') r`, [academy, c]);
};

beforeAll(async () => {
  db = await createDb();
  [owner, fullAdmin, feesHelper, classesHelper, otherOwner, referrer, r2, r3, fam1, fam2, fam3, fam4, fam5, fam6, famR2, payer, bystander, lateFam, otherStudent] = await Promise.all(
    ["owner", "fullAdmin", "feesHelper", "classesHelper", "otherOwner", "referrer", "r2", "r3", "fam1", "fam2", "fam3", "fam4", "fam5", "fam6", "famR2", "payer", "bystander", "lateFam", "otherStudent"].map((n) => newUser(db, n)),
  );
  for (const [id, name] of [[referrer, "referrer"], [r2, "r2"], [r3, "r3"], [fam1, "fam1"], [fam2, "fam2"], [fam3, "fam3"], [fam4, "fam4"], [fam5, "fam5"], [fam6, "fam6"], [famR2, "famr2"], [payer, "payer"], [bystander, "bystander"], [lateFam, "latefam"]] as const) {
    await setEmail(id, `${name}@example.test`);
  }
  await su(`insert into profiles (id, full_name) values ($1,'Sara Referrer') on conflict (id) do update set full_name = excluded.full_name`, [referrer]);
  academy = (await q(owner, `select register_academy('Referral Academy','referral-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Academy','other-academy') r`))[0].r;
  await db.exec(`update academies set status='active'`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values
       ($1,$2,'academy_admin',null), ($1,$3,'academy_admin',array['fees']), ($1,$4,'academy_admin',array['classes']),
       ($1,$5,'student',null), ($1,$6,'student',null), ($1,$7,'student',null), ($1,$8,'student',null), ($1,$9,'student',null), ($1,$10,'student',null),
       ($1,$11,'student',null), ($1,$12,'student',null), ($1,$13,'student',null), ($1,$14,'student',null), ($1,$15,'student',null), ($1,$16,'student',null), ($1,$17,'student',null), ($18,$19,'student',null)`,
    [academy, fullAdmin, feesHelper, classesHelper, referrer, r2, r3, fam1, fam2, fam3, fam4, fam5, fam6, famR2, payer, bystander, lateFam, other, otherStudent],
  );
  today = (await su(`select local_today()::text d`))[0].d;
});

describe("the program is off until the owner switches it on", () => {
  it("is off by default, and a student cannot get a code", async () => {
    expect(await q(referrer, `select referral_program($1) p`, [academy]).then((r) => r[0].p)).toEqual({ enabled: false, percent: 20 });
    expect(await msg(codeOf(referrer))).toMatch(/not switched on/);
  });

  it("a trial request with a code still goes through while it is off, and nothing is linked", async () => {
    const r = await ask("early@example.test", "ABCD2345");
    expect(r.ref).toBe("unknown");
    expect(await row(`select count(*)::int n from enquiries where id=$1`, [r.id])).toEqual({ n: 1 });
    expect(await row(`select count(*)::int n from referrals`)).toEqual({ n: 0 });
  });

  it("only the owner or a full administrator can switch it on or change the percentage", async () => {
    for (const u of [feesHelper, classesHelper, referrer, otherOwner]) expect(await msg(enable(true, 20, u)), String(u)).toMatch(/Only the owner|permission/);
    expect(await msg(enable(true, 20, null))).toMatch(/permission denied/);
    expect(await msg(enable(true, 4))).toMatch(/between 5% and 50%/);
    expect(await msg(enable(true, 51))).toMatch(/between 5% and 50%/);
    expect(await msg(q(owner, `select save_referral_settings($1,null,20)`, [academy]))).toMatch(/Choose on or off/);
    expect(await msg(enable(true, 20, fullAdmin))).toBe("ok");
    expect(await row(`select enabled, reward_percent from referral_settings where academy_id=$1`, [academy])).toEqual({ enabled: true, reward_percent: 20 });
    expect(await row(`select count(*)::int n from audit_logs where action='referral.settings_saved' and academy_id=$1`, [academy])).toEqual({ n: 1 });
  });

  it("people outside the academy cannot read the settings", async () => {
    expect(await msg(q(otherStudent, `select referral_program($1)`, [academy]))).toMatch(/Not allowed/);
    expect(await msg(q(null, `select referral_program($1)`, [academy]))).toMatch(/permission denied/);
    expect(await q(feesHelper, `select referral_program($1) p`, [academy]).then((r) => r[0].p.enabled)).toBe(true);
  });
});

describe("a student's code", () => {
  it("is eight easy letters and numbers, made once, and different for each student", async () => {
    const a = await codeOf(referrer);
    expect(a).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
    expect(await codeOf(referrer)).toBe(a);
    expect(await codeOf(r2)).not.toBe(a);
    expect(await row(`select count(*)::int n from referral_codes where student_id=$1`, [referrer])).toEqual({ n: 1 });
  });

  it("is only for the academy's own students", async () => {
    for (const u of [owner, feesHelper, otherStudent, otherOwner]) expect(await msg(codeOf(u)), String(u)).toMatch(/Not allowed/);
    expect(await msg(codeOf(null))).toMatch(/permission denied/);
  });
});

describe("linking a trial request to a code", () => {
  it("links a real code, whatever the capitals, spaces or dashes, and keeps the percentage that applied then", async () => {
    const code = await codeOf(referrer);
    const messy = ` ${code.slice(0, 4).toLowerCase()}-${code.slice(4).toLowerCase()} `;
    const r = await ask("Fam1@Example.test", messy, "Fam One Parent");
    expect(r.ref).toBe("linked");
    const ref = await referralFor("fam1@example.test");
    expect(ref).toMatchObject({ referrer_id: referrer, referred_name: "Fam One Parent", percent: 20, status: "requested", enquiry_id: r.id });
  });

  it("changing the percentage later does not change a referral already made", async () => {
    await enable(true, 30);
    const r = await ask("fam2@example.test", await codeOf(referrer));
    expect(r.ref).toBe("linked");
    expect((await referralFor("fam2@example.test")).percent).toBe(30);
    expect((await referralFor("fam1@example.test")).percent).toBe(20);
  });

  it("no code, a wrong code and a code from another academy all leave the request standing and link nothing", async () => {
    const none = await ask("nocode@example.test", null);
    expect(none.ref).toBe("none");
    const wrong = await ask("wrong@example.test", "ZZZZ9999");
    expect(wrong.ref).toBe("unknown");
    await q(otherOwner, `select save_referral_settings($1,true,20)`, [other]);
    const foreign = await q(otherStudent, `select my_referral_code($1) c`, [other]).then((r) => r[0].c as string);
    const wrongAcademy = await ask("foreign@example.test", foreign);
    expect(wrongAcademy.ref).toBe("unknown");
    for (const id of [none.id, wrong.id, wrongAcademy.id]) expect(await row(`select count(*)::int n from enquiries where id=$1`, [id])).toEqual({ n: 1 });
    expect(await row(`select count(*)::int n from referrals where referred_email in ('nocode@example.test','wrong@example.test','foreign@example.test')`)).toEqual({ n: 0 });
  });

  it("a family cannot refer itself", async () => {
    const r = await ask("referrer@example.test", await codeOf(referrer));
    expect(r.ref).toBe("unknown");
    expect(await referralFor("referrer@example.test")).toBeUndefined();
  });

  it("the first code a family uses wins; a second code for the same family is not linked", async () => {
    const r = await ask("fam1@example.test", await codeOf(r2));
    expect(r.ref).toBe("unknown");
    expect(await row(`select count(*)::int n from referrals where referred_email='fam1@example.test'`)).toEqual({ n: 1 });
  });

  it("a family that has already paid this academy is not new", async () => {
    await pay(await fee(payer, "Old fee"), 100000);
    const r = await ask("payer@example.test", await codeOf(referrer));
    expect(r.ref).toBe("unknown");
    expect(await referralFor("payer@example.test")).toBeUndefined();
  });

  it("a code whose owner is no longer an active student cannot be used", async () => {
    const code = await codeOf(r3);
    await su(`update memberships set status='suspended' where user_id=$1 and academy_id=$2`, [r3, academy]);
    expect((await ask("fam-for-r3@example.test", code)).ref).toBe("unknown");
  });
});

describe("the reward", () => {
  it("both families get a credit when the new family's first payment is approved", async () => {
    const f = await fee(fam1, "First month");
    expect(await credits(referrer)).toEqual([]);
    await pay(f, 100000);
    const ref = await referralFor("fam1@example.test");
    expect(ref).toMatchObject({ status: "rewarded", referred_student_id: fam1 });
    expect(ref.rewarded_at).toBeTruthy();
    expect(await credits(referrer)).toEqual([{ role: "referrer", percent: 20 }]);
    expect(await credits(fam1)).toEqual([{ role: "new_family", percent: 20 }]);
    const note = await su(`select user_id, link from notifications where kind='general' and dedupe_key like 'referral-credit:%' order by created_at`);
    expect(note.map((n) => n.user_id).sort()).toEqual([referrer, fam1].sort());
    expect(note.every((n) => n.link === "/learn/fees")).toBe(true);
    const expires = await row(`select (expires_at > now() + interval '11 months' and expires_at < now() + interval '13 months') ok from referral_credits where student_id=$1`, [fam1]);
    expect(expires.ok).toBe(true);
  });

  it("later payments from the same family reward nothing more", async () => {
    const f2 = await fee(fam1, "Second month");
    await pay(f2, 100000);
    expect(await credits(referrer)).toHaveLength(1);
    expect(await credits(fam1)).toHaveLength(1);
  });

  it("a payment waiting to be checked rewards nothing; approving it does", async () => {
    const f = await fee(fam2, "First month");
    const p = (await su(
      `insert into fee_payments (academy_id,fee_id,student_id,amount_paisa,method,status,source,proof_path,reference) values ($1,$2,$3,100000,'bank_transfer','pending','student','p','REF-FAM2') returning id`,
      [academy, f, fam2],
    ))[0].id;
    expect((await referralFor("fam2@example.test")).status).toBe("requested");
    await q(feesHelper, `select decide_fee_payment($1,true)`, [p]);
    expect((await referralFor("fam2@example.test")).status).toBe("rewarded");
    expect(await credits(fam2)).toEqual([{ role: "new_family", percent: 30 }]);
    expect(await credits(referrer)).toHaveLength(2);
  });

  it("a payment turned down rewards nothing", async () => {
    const r = await ask("fam6@example.test", await codeOf(referrer));
    expect(r.ref).toBe("linked");
    const f = await fee(fam6, "First month");
    const p = (await su(
      `insert into fee_payments (academy_id,fee_id,student_id,amount_paisa,method,status,source,proof_path,reference) values ($1,$2,$3,100000,'bank_transfer','pending','student','p','REF-FAM6') returning id`,
      [academy, f, fam6],
    ))[0].id;
    await q(feesHelper, `select decide_fee_payment($1,false,'Not received')`, [p]);
    expect((await referralFor("fam6@example.test")).status).toBe("requested");
    expect(await credits(fam6)).toEqual([]);
  });

  it("a family whose referrer left the academy still gets its own credit, and the referrer gets none", async () => {
    const r = await ask("famr2@example.test", await codeOf(r2));
    expect(r.ref).toBe("linked");
    await su(`update memberships set status='removed' where user_id=$1 and academy_id=$2`, [r2, academy]);
    await pay(await fee(famR2, "First month"), 100000);
    expect((await referralFor("famr2@example.test")).status).toBe("rewarded");
    expect(await credits(famR2)).toEqual([{ role: "new_family", percent: 30 }]);
    expect(await credits(r2)).toEqual([]);
  });

  it("switching the program off stops new rewards", async () => {
    const r = await ask("fam3@example.test", await codeOf(referrer));
    expect(r.ref).toBe("linked");
    await enable(false, 30);
    await pay(await fee(fam3, "First month"), 100000);
    expect((await referralFor("fam3@example.test")).status).toBe("requested");
    expect(await credits(fam3)).toEqual([]);
    await enable(true, 30);
  });
});

describe("spending a credit", () => {
  let c20: string, c30: string, famCredit: string;

  beforeAll(async () => {
    const mine = await myCredits(referrer);
    c20 = mine.find((c) => c.percent === 20)!.credit_id;
    c30 = mine.find((c) => c.percent === 30)!.credit_id;
    famCredit = (await myCredits(fam1))[0].credit_id;
  });

  it("takes the percentage off one instalment and says so on the fee", async () => {
    const f = await fee(referrer, "Term 1");
    const r = await useCredit(referrer, f, c20);
    expect(r).toMatchObject({ discount_paisa: 20000, percent: 20 });
    expect(await row(`select discount_paisa d, discount_note n from student_fees where id=$1`, [f])).toEqual({ d: 20000, n: "Referral credit: 20% off" });
    const state = (await myCredits(referrer)).find((c) => c.credit_id === c20);
    expect(state).toMatchObject({ state: "used", used_title: "Term 1" });
    expect(await row(`select count(*)::int n from audit_logs where action='referral.credit_used' and actor_id=$1`, [referrer])).toEqual({ n: 1 });
  });

  it("a credit is used once, and only by its owner on their own fee", async () => {
    const f2 = await fee(referrer, "Term 2");
    expect(await msg(useCredit(referrer, f2, c20))).toMatch(/already been used/);
    expect(await msg(useCredit(referrer, f2, famCredit))).toMatch(/Credit not found/);
    expect(await msg(useCredit(fam1, f2, famCredit))).toMatch(/Fee not found/);
    expect(await msg(useCredit(null, f2, c30))).toMatch(/permission denied/);
    expect(await msg(useCredit(otherStudent, f2, c30))).toMatch(/Fee not found/);
  });

  it("is refused on a fee that already has a discount or a payment sent", async () => {
    const disc = await fee(referrer, "Discounted", 100000, { discount: 5000 });
    expect(await msg(useCredit(referrer, disc, c30))).toMatch(/already has a discount/);
    const f = await fee(referrer, "Term 3");
    const p = (await su(
      `insert into fee_payments (academy_id,fee_id,student_id,amount_paisa,method,status,source,proof_path,reference) values ($1,$2,$3,50000,'bank_transfer','pending','student','p','REF-T3') returning id`,
      [academy, f, referrer],
    ))[0].id;
    expect(await msg(useCredit(referrer, f, c30))).toMatch(/payment has already been sent/);
    await su(`delete from fee_payments where id=$1`, [p]);
    expect(await useCredit(referrer, f, c30)).toMatchObject({ discount_paisa: 30000, percent: 30 });
  });

  it("is refused once it has expired, and the list says so", async () => {
    const f = await fee(fam2, "Second month");
    const id = (await myCredits(fam2))[0].credit_id;
    await su(`update referral_credits set expires_at = now() - interval '1 day' where id=$1`, [id]);
    expect(await msg(useCredit(fam2, f, id))).toMatch(/has expired/);
    expect((await myCredits(fam2))[0].state).toBe("expired");
  });

  it("comes back when the fee it was used on is cancelled", async () => {
    const f = await fee(fam1, "Cancelled one");
    await useCredit(fam1, f, famCredit);
    expect((await myCredits(fam1))[0].state).toBe("used");
    await cancelFee(f);
    expect((await myCredits(fam1))[0].state).toBe("available");
    const again = await fee(fam1, "Replacement");
    expect(await useCredit(fam1, again, famCredit)).toMatchObject({ discount_paisa: 20000 });
  });

  it("never makes a fee free", async () => {
    const tiny = await fee(bystander, "Tiny", 100);
    const ref = (await su(`insert into referrals (academy_id,referrer_id,referred_name,referred_email,percent,status) values ($1,$2,'Test','tiny@example.test',20,'declined') returning id`, [academy, bystander]))[0].id;
    const credit = (await su(`insert into referral_credits (academy_id,referral_id,student_id,role,percent,expires_at) values ($1,$2,$3,'referrer',20,now() + interval '1 month') returning id`, [academy, ref, bystander]))[0].id;
    expect(await msg(useCredit(bystander, tiny, credit))).toMatch(/too small/);
    const cancelled = await fee(bystander, "Cancelled", 100000);
    await cancelFee(cancelled);
    expect(await msg(useCredit(bystander, cancelled, credit))).toMatch(/Fee not found|cancelled/);
  });
});

describe("what a family can see", () => {
  it("their own referrals show when and how far each got, never who", async () => {
    const mine = await q(referrer, `select * from my_referrals($1)`, [academy]);
    expect(mine.length).toBeGreaterThanOrEqual(3);
    expect(Object.keys(mine[0]).sort()).toEqual(["created_at", "status"]);
    expect(new Set(mine.map((m) => m.status))).toEqual(new Set(["waiting", "rewarded"]));
    expect(await q(fam1, `select * from my_referrals($1)`, [academy])).toEqual([]);
  });

  it("credits are only ever their own", async () => {
    expect((await myCredits(fam1)).every((c) => c.role === "new_family")).toBe(true);
    expect(await q(bystander, `select * from my_referral_credits($1)`, [academy]).then((r) => r.filter((c) => c.role === "new_family" && c.percent === 30))).toEqual([]);
    expect(await msg(q(otherStudent, `select * from my_referral_credits($1)`, [academy]))).toMatch(/Not allowed/);
  });

  it("the tables cannot be read or written directly", async () => {
    for (const t of ["referral_settings", "referral_codes", "referrals", "referral_credits"]) {
      for (const u of [referrer, owner, null]) expect(await msg(q(u, `select * from ${t}`)), `${t} ${u}`).toMatch(/permission denied/);
    }
    expect(await msg(q(referrer, `update student_fees set discount_paisa = 90000 where student_id=$1`, [referrer]))).toMatch(/permission denied/);
  });
});

describe("what the academy's staff do", () => {
  it("the fees team sees every referral; nobody else does", async () => {
    const list = await q(feesHelper, `select * from referral_list($1)`, [academy]);
    expect(list.length).toBeGreaterThanOrEqual(4);
    expect(list.find((l) => l.referred_email === "fam1@example.test")).toMatchObject({ referrer_name: "Sara Referrer", status: "rewarded", percent: 20, matched: true });
    expect(list[0].status).toBe("requested");
    for (const u of [classesHelper, referrer, otherStudent, otherOwner]) expect(await msg(q(u, `select * from referral_list($1)`, [academy])), String(u)).toMatch(/Not allowed/);
    expect(await msg(q(null, `select * from referral_list($1)`, [academy]))).toMatch(/permission denied/);
  });

  it("a referral that is declined is never rewarded, and can only be declined while it waits", async () => {
    const r = await ask("fam4.parent@example.test", await codeOf(referrer));
    expect(r.ref).toBe("linked");
    const id = (await referralFor("fam4.parent@example.test")).id;
    for (const u of [classesHelper, referrer, otherOwner]) expect(await msg(q(u, `select decline_referral($1,'no')`, [id])), String(u)).toMatch(/Referral not found/);
    await q(feesHelper, `select decline_referral($1,'Already enrolled before')`, [id]);
    expect(await row(`select status, note from referrals where id=$1`, [id])).toEqual({ status: "declined", note: "Already enrolled before" });
    expect(await msg(q(feesHelper, `select decline_referral($1,null)`, [id]))).toMatch(/still waiting/);
    await su(`update referrals set referred_student_id=$2 where id=$1`, [id, fam4]);
    await pay(await fee(fam4, "First month"), 100000);
    expect((await row(`select status from referrals where id=$1`, [id])).status).toBe("declined");
    expect(await credits(fam4)).toEqual([]);
  });

  it("matching a student by their account email rewards them on their first payment", async () => {
    const r = await ask("fam5.parent@example.test", await codeOf(referrer));
    expect(r.ref).toBe("linked");
    const id = (await referralFor("fam5.parent@example.test")).id;
    expect(await msg(q(feesHelper, `select link_referral_student($1,'nobody@example.test')`, [id]))).toMatch(/No student of this academy has that email/);
    expect(await msg(q(feesHelper, `select link_referral_student($1,'referrer@example.test')`, [id]))).toMatch(/cannot refer itself/);
    expect(await msg(q(feesHelper, `select link_referral_student($1,'  ')`, [id]))).toMatch(/Enter the email/);
    for (const u of [classesHelper, fam5, otherOwner]) expect(await msg(q(u, `select link_referral_student($1,'fam5@example.test')`, [id])), String(u)).toMatch(/Referral not found/);
    expect(await q(feesHelper, `select link_referral_student($1,'FAM5@example.test') r`, [id]).then((r2) => r2[0].r)).toBe(false);
    expect((await row(`select referred_student_id s from referrals where id=$1`, [id])).s).toBe(fam5);
    await pay(await fee(fam5, "First month"), 100000);
    expect((await row(`select status from referrals where id=$1`, [id])).status).toBe("rewarded");
    expect(await credits(fam5)).toEqual([{ role: "new_family", percent: 30 }]);
  });

  it("matching after the student has already paid since the referral gives the credits straight away", async () => {
    const referral = await ask("late.parent@example.test", await codeOf(referrer));
    expect(referral.ref).toBe("linked");
    const id = (await referralFor("late.parent@example.test")).id;
    await pay(await fee(lateFam, "First month"), 100000);
    expect(await credits(lateFam)).toEqual([]);
    expect(await q(feesHelper, `select link_referral_student($1,'latefam@example.test') r`, [id]).then((r) => r[0].r)).toBe(true);
    expect((await row(`select status from referrals where id=$1`, [id])).status).toBe("rewarded");
    expect(await credits(lateFam)).toEqual([{ role: "new_family", percent: 30 }]);
  });

  it("a student who paid before the referral was made cannot be matched to it", async () => {
    const r = await ask("old.parent@example.test", await codeOf(referrer));
    expect(r.ref).toBe("linked");
    const id = (await referralFor("old.parent@example.test")).id;
    expect(await msg(q(feesHelper, `select link_referral_student($1,'payer@example.test')`, [id]))).toMatch(/paid before the referral was made/);
  });
});

describe("a failure in the reward never stops a payment", () => {
  it("the payment is still approved when the reward step breaks", async () => {
    const r = await ask("fam6@example.test", await codeOf(referrer), "Fam Six Again");
    expect(r.ref).toBe("unknown");
    const id = (await referralFor("fam6@example.test")).id;
    await su(`create or replace function public.referral_grant_credits(p_referral uuid, p_new_student uuid) returns boolean language plpgsql as $$ begin raise exception 'broken on purpose'; end $$`);
    const f = await fee(fam6, "Second month");
    const p = await pay(f, 100000);
    expect(await row(`select status from fee_payments where id=$1`, [p[0].id])).toEqual({ status: "approved" });
    expect((await row(`select status from referrals where id=$1`, [id])).status).toBe("requested");
    expect(await credits(fam6)).toEqual([]);
  });
});

// Migration 59: the public website asks whether the owner's program is on. Only the owner's own academy (is_house) counts, only while it is
// active, and the percentage is never returned while the program is off.
describe("what the public website may ask", () => {
  const ask59 = async (user: string | null = null) => (await q(user, `select site_referral_program() r`))[0].r as { enabled: boolean; percent?: number };

  it("says off when no academy is the owner's own, even if another academy has the program on", async () => {
    await enable(true, 30);
    expect(await ask59()).toEqual({ enabled: false });
  });

  it("anyone may ask, signed in or not, and gets the same answer", async () => {
    await su(`update academies set is_house = true where id=$1`, [academy]);
    const anon = await ask59();
    expect(await ask59(bystander)).toEqual(anon);
    expect(await ask59(owner)).toEqual(anon);
  });

  it("says on, with the owner's percentage, while the owner's academy has the program on", async () => {
    await enable(true, 30);
    expect(await ask59()).toEqual({ enabled: true, percent: 30 });
    await enable(true, 15);
    expect(await ask59()).toEqual({ enabled: true, percent: 15 });
  });

  it("says off and leaves out the percentage when the program is switched off", async () => {
    await enable(false, 15);
    const r = await ask59();
    expect(r).toEqual({ enabled: false });
    expect(Object.keys(r)).toEqual(["enabled"]);
  });

  it("says off when the owner has never saved settings", async () => {
    await su(`delete from referral_settings where academy_id=$1`, [academy]);
    expect(await ask59()).toEqual({ enabled: false });
  });

  it("says off while the owner's academy is not active, and when it is removed", async () => {
    await enable(true, 20);
    await su(`update academies set status='suspended' where id=$1`, [academy]);
    expect(await ask59()).toEqual({ enabled: false });
    await su(`update academies set status='active' where id=$1`, [academy]);
    expect(await ask59()).toEqual({ enabled: true, percent: 20 });
    await su(`update academies set deleted_at=now() where id=$1`, [academy]);
    expect(await ask59()).toEqual({ enabled: false });
    await su(`update academies set deleted_at=null where id=$1`, [academy]);
  });

  it("is callable by visitors and signed-in people only, and opens no table", async () => {
    const g = await su(`select has_function_privilege('anon','public.site_referral_program()','execute') a, has_function_privilege('authenticated','public.site_referral_program()','execute') b`);
    expect(g[0]).toEqual({ a: true, b: true });
    for (const t of ["referral_settings", "referral_codes", "referrals", "referral_credits"]) {
      expect(await msg(q(null, `select * from ${t}`))).toMatch(/permission denied/i);
    }
    await su(`update academies set is_house = false where id=$1`, [academy]);
  });
});
