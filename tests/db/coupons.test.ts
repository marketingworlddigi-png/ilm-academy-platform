import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

let db: Db;
let owner: string, feesHelper: string, classesHelper: string, otherOwner: string;
let s1: string, s2: string, s3: string, s4: string, outsider: string;
let academy: string, other: string, course: string, course2: string;
let today: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const row = async (sql: string, params: unknown[] = []) => (await su(sql, params))[0];
const day = (n: number) => { const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const arr = (ids: string[]) => `array[${ids.map((i) => `'${i}'`).join(",")}]::uuid[]`;

const make = async (user: string | null, over: Record<string, unknown> = {}) => {
  const x = { academy, code: "SIBLING10", label: "Sibling discount", kind: "percent", value: 10, course: null, until: null, max: null, ...over };
  return (await q(user, `select create_coupon($1,$2,$3,$4,$5,$6,$7,$8) id`, [x.academy, x.code, x.label, x.kind, x.value, x.course, x.until, x.max]))[0].id as string;
};
const charge = async (student: string, title: string, amount: number, n = 1, extra: Record<string, unknown> = {}) => {
  const x = { course: null as string | null, discount: 0, ...extra };
  await q(owner, `select create_fees(p_academy=>$1,p_title=>$2,p_amount_paisa=>$3,p_due_on=>$4,p_students=>${arr([student])},p_batch=>null,p_course=>$5,p_discount_paisa=>$6,p_discount_note=>$7,p_installments=>$8,p_every_months=>1,p_note=>null) r`,
    [academy, title, amount, day(10), x.course, x.discount, x.discount ? "Staff discount" : null, n]);
  return (await su(`select id from student_fees where student_id=$1 and title=$2 and installment_no=1 and cancelled_at is null`, [student, title]))[0].id as string;
};
const redeem = (user: string | null, fee: string, code: string) => q(user, `select redeem_coupon($1,$2) r`, [fee, code]).then((r) => r[0].r as { discount_paisa: number; code: string; label: string });
const cancelFee = async (fee: string) => {
  const c = (await row(`select charge_id from student_fees where id=$1`, [fee])).charge_id;
  await q(owner, `select cancel_charge($1,$2,'mistake') r`, [academy, c]);
};
const msg = (p: Promise<unknown>) => p.then(() => "ok", (e: Error) => e.message);
const fees = (student: string, title: string) => su(`select installment_no n, amount_paisa a, discount_paisa d, discount_note dn from student_fees where student_id=$1 and title=$2 and cancelled_at is null order by installment_no`, [student, title]);

beforeAll(async () => {
  db = await createDb();
  [owner, feesHelper, classesHelper, otherOwner, s1, s2, s3, s4, outsider] = await Promise.all(
    ["owner", "feesHelper", "classesHelper", "otherOwner", "s1", "s2", "s3", "s4", "outsider"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Coupon Academy','coupon-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Academy','other-academy') r`))[0].r;
  await db.exec(`update academies set status='active'`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values
       ($1,$2,'academy_admin',array['fees']), ($1,$3,'academy_admin',array['classes']),
       ($1,$4,'student',null), ($1,$5,'student',null), ($1,$6,'student',null), ($1,$7,'student',null), ($8,$9,'student',null)`,
    [academy, feesHelper, classesHelper, s1, s2, s3, s4, other, outsider],
  );
  course = (await su(`insert into courses (academy_id,slug,title,created_by) values ($1,'sarf','Sarf Basics',$2) returning id`, [academy, owner]))[0].id;
  course2 = (await su(`insert into courses (academy_id,slug,title,created_by) values ($1,'nahw','Nahw',$2) returning id`, [academy, owner]))[0].id;
  today = (await su(`select local_today()::text d`))[0].d;
});

describe("making codes", () => {
  it("the owner and a fees helper can; nobody else can", async () => {
    expect(await msg(make(owner, { code: "OWNER10" }))).toBe("ok");
    expect(await msg(make(feesHelper, { code: "HELPER10" }))).toBe("ok");
    for (const u of [classesHelper, s1, otherOwner]) expect(await msg(make(u, { code: "NOPE1000" })), String(u)).toMatch(/Not allowed/);
    expect(await msg(make(null, { code: "NOPE1000" }))).toMatch(/permission denied/);
  });

  it("cleans up the code (capitals, no spaces or dashes) and refuses bad ones", async () => {
    await make(owner, { code: " eid-500 ", kind: "fixed", value: 50000 });
    expect((await row(`select code from coupons where academy_id=$1 and label='Sibling discount' and kind='fixed'`, [academy])).code).toBe("EID500");
    for (const bad of ["abc", "A".repeat(21), "EID_500", "عید1234", ""]) expect(await msg(make(owner, { code: bad })), bad).toMatch(/4 to 20 letters and numbers/);
    expect(await msg(make(owner, { code: "eid500" }))).toMatch(/already have a code EID500/);
    // The same code in a different academy is fine.
    expect(await msg(make(otherOwner, { academy: other, code: "EID500" }))).toBe("ok");
  });

  it("checks the name, kind, amount, date, limit and course", async () => {
    expect(await msg(make(owner, { code: "CHK00001", label: " " }))).toMatch(/name of 2 to 80/);
    expect(await msg(make(owner, { code: "CHK00002", kind: "half" }))).toMatch(/percentage or a fixed amount/);
    expect(await msg(make(owner, { code: "CHK00003", value: 0 }))).toMatch(/between 1 and 99/);
    expect(await msg(make(owner, { code: "CHK00004", value: 100 }))).toMatch(/between 1 and 99/);
    expect(await msg(make(owner, { code: "CHK00005", kind: "fixed", value: 99 }))).toMatch(/between \$1 and \$10,000/);
    expect(await msg(make(owner, { code: "CHK00006", kind: "fixed", value: 1000001 }))).toMatch(/between \$1 and \$10,000/);
    expect(await msg(make(owner, { code: "CHK00007", until: day(-1) }))).toMatch(/end date has already passed/);
    expect(await msg(make(owner, { code: "CHK00008", max: 0 }))).toMatch(/number of uses/);
    expect(await msg(make(owner, { code: "CHK00009", course: "00000000-0000-4000-8000-000000000000" }))).toMatch(/does not belong/);
    expect(await msg(make(owner, { code: "CHK00010", until: today }))).toBe("ok");
  });

  it("keeps at most 200 codes for an academy", async () => {
    const n = (await row(`select count(*)::int c from coupons where academy_id=$1`, [academy])).c as number;
    await db.query(`insert into coupons (academy_id,code,label,kind,value) select $1, 'BULK'||lpad(g::text,5,'0'), 'Bulk', 'percent', 5 from generate_series(1,$2) g`, [academy, 200 - n]);
    expect(await msg(make(owner, { code: "ONEMORE1" }))).toMatch(/up to 200 codes/);
    await db.query(`delete from coupons where code like 'BULK%'`);
  });

  it("only the academy's fee staff can read the codes and the uses", async () => {
    expect((await q(owner, `select count(*)::int c from coupons`))[0].c).toBeGreaterThan(0);
    expect((await q(feesHelper, `select count(*)::int c from coupons where academy_id=$1`, [academy]))[0].c).toBeGreaterThan(0);
    for (const u of [classesHelper, s1, outsider, null]) {
      const r = await msg(q(u, `select count(*)::int c from coupons where academy_id=$1`, [academy]));
      if (r !== "ok") expect(r, String(u)).toMatch(/permission denied/);
      else expect((await q(u, `select count(*)::int c from coupons where academy_id=$1`, [academy]))[0].c, String(u)).toBe(0);
    }
    expect(await msg(q(s1, `insert into coupons (academy_id,code,label,kind,value) values ($1,'HACK1000','x','percent',50)`, [academy]))).toMatch(/permission denied/);
    expect(await msg(q(owner, `update coupons set value=99 where academy_id=$1`, [academy]))).toMatch(/permission denied/);
    expect(await msg(q(s1, `select * from coupon_list($1)`, [academy]))).toMatch(/Not allowed/);
    expect(await msg(q(classesHelper, `select * from coupon_uses($1)`, [academy]))).toMatch(/Not allowed/);
    const list = await q(feesHelper, `select * from coupon_list($1)`, [academy]);
    expect(list.find((c) => c.code === "SIBLING10" || c.code === "OWNER10")).toMatchObject({ state: "active", used: 0 });
  });
});

describe("turning codes on and off, deleting", () => {
  it("a code that is off cannot be used, and turning it back on works", async () => {
    const id = await make(owner, { code: "TOGGLE10" });
    const fee = await charge(s1, "Toggle fee", 100000);
    await q(feesHelper, `select set_coupon_active($1,false)`, [id]);
    expect((await q(owner, `select state from coupon_list($1) where code='TOGGLE10'`, [academy]))[0].state).toBe("off");
    expect(await msg(redeem(s1, fee, "TOGGLE10"))).toMatch(/not valid or has expired/);
    await q(feesHelper, `select set_coupon_active($1,true)`, [id]);
    expect(await msg(redeem(s1, fee, "TOGGLE10"))).toBe("ok");
    expect(await msg(q(classesHelper, `select set_coupon_active($1,false)`, [id]))).toMatch(/not found/);
    expect(await msg(q(otherOwner, `select set_coupon_active($1,false)`, [id]))).toMatch(/not found/);
  });

  it("a used code cannot be deleted, an unused one can", async () => {
    const used = (await row(`select id from coupons where code='TOGGLE10'`)).id;
    expect(await msg(q(owner, `select delete_coupon($1)`, [used]))).toMatch(/has been used/);
    const fresh = await make(owner, { code: "DELETE10" });
    expect(await msg(q(classesHelper, `select delete_coupon($1)`, [fresh]))).toMatch(/not found/);
    expect(await msg(q(owner, `select delete_coupon($1)`, [fresh]))).toBe("ok");
    expect(await row(`select 1 x from coupons where id=$1`, [fresh])).toBeUndefined();
    expect((await row(`select count(*)::int c from audit_logs where action in ('coupon.created','coupon.off','coupon.on','coupon.deleted')`)).c).toBeGreaterThan(4);
  });
});

describe("using a code", () => {
  it("takes a percentage off every instalment of a fee and says what it saved", async () => {
    await make(owner, { code: "PCT20", label: "Twenty percent", value: 20 });
    const fee = await charge(s2, "Three part fee", 100000, 3);
    const r = await redeem(s2, fee, "pct20");
    expect(r).toMatchObject({ code: "PCT20", label: "Twenty percent" });
    const rows = await fees(s2, "Three part fee");
    expect(rows.map((x) => x.d)).toEqual(rows.map((x) => Math.round(x.a * 0.2)));
    expect(rows.reduce((s, x) => s + x.d, 0)).toBe(r.discount_paisa);
    expect(rows[0].dn).toBe("Code PCT20: Twenty percent");
    const mine = await q(s2, `select * from my_fees($1) where title='Three part fee' order by installment_no`, [academy]);
    expect(mine.map((x) => x.net_paisa)).toEqual(rows.map((x) => x.a - x.d));
    expect(mine.reduce((s, x) => s + Number(x.balance_paisa), 0)).toBe(rows.reduce((s, x) => s + x.a - x.d, 0));
  });

  it("shares a fixed amount across the instalments and the last one takes the remainder", async () => {
    await make(owner, { code: "FIX1000", label: "Rs 1,000 off", kind: "fixed", value: 100000 });
    const fee = await charge(s3, "Shared fee", 300001, 3);
    const r = await redeem(s3, fee, "FIX1000");
    expect(r.discount_paisa).toBe(100000);
    const rows = await fees(s3, "Shared fee");
    expect(rows.length).toBe(3);
    expect(rows.reduce((s, x) => s + x.d, 0)).toBe(100000);
    expect(rows.every((x) => x.d > 0 && x.d < x.a)).toBe(true);
  });

  it("never makes a fee free: $1 always stays, and what was really saved is what is recorded", async () => {
    await make(owner, { code: "BIGFIX99", label: "Huge", kind: "fixed", value: 1000000 });
    const fee = await charge(s4, "Small fee", 50000, 2);
    const r = await redeem(s4, fee, "BIGFIX99");
    const rows = await fees(s4, "Small fee");
    expect(rows.every((x) => x.a - x.d === 100)).toBe(true);
    expect(r.discount_paisa).toBe(rows.reduce((s, x) => s + x.d, 0));
    expect((await row(`select discount_paisa d from coupon_redemptions where student_id=$1`, [s4])).d).toBe(r.discount_paisa);
  });

  it("answers the same way for a wrong, off or out-of-date code, so codes cannot be probed", async () => {
    const fee = await charge(s1, "Probe fee", 100000);
    await make(owner, { code: "OLDCODE1", until: today });
    await db.query(`update coupons set valid_until = (local_today() - 1) where code='OLDCODE1'`);
    await make(owner, { code: "OFFCODE1" });
    await q(owner, `select set_coupon_active((select id from coupons where code='OFFCODE1' and academy_id=$1),false)`, [academy]);
    for (const code of ["NOSUCH99", "OLDCODE1", "OFFCODE1", "ab", "", "!!!!!!!!"]) expect(await msg(redeem(s1, fee, code)), code).toBe("That code is not valid or has expired");
    expect(await row(`select 1 x from coupon_redemptions where student_id=$1 and charge_id=(select charge_id from student_fees where id=$2)`, [s1, fee])).toBeUndefined();
  });

  it("a code from another academy is not found", async () => {
    await q(otherOwner, `select create_coupon($1,'OTHERONLY','Other','percent',10,null,null,null)`, [other]);
    const fee = await charge(s1, "Cross fee", 100000);
    expect(await msg(redeem(s1, fee, "OTHERONLY"))).toMatch(/not valid or has expired/);
  });

  it("only the student who owns the fee can use a code on it", async () => {
    const fee = await charge(s1, "Owned fee", 100000);
    expect(await msg(redeem(s2, fee, "SIBLING10"))).toMatch(/Fee not found/);
    expect(await msg(redeem(outsider, fee, "SIBLING10"))).toMatch(/Fee not found/);
    expect(await msg(redeem(owner, fee, "SIBLING10"))).toMatch(/Fee not found/);
    expect(await msg(redeem(null, fee, "SIBLING10"))).toMatch(/permission denied/);
    expect((await fees(s1, "Owned fee"))[0].d).toBe(0);
  });

  it("a code for one course only works on a fee for that course", async () => {
    await make(owner, { code: "SARFONLY", label: "Sarf only", value: 25, course });
    const feeNahw = await charge(s1, "Nahw fee", 100000, 1, { course: course2 });
    const feeNone = await charge(s1, "General fee", 100000);
    const feeSarf = await charge(s1, "Sarf fee", 100000, 1, { course });
    expect(await msg(redeem(s1, feeNahw, "SARFONLY"))).toMatch(/different course/);
    expect(await msg(redeem(s1, feeNone, "SARFONLY"))).toMatch(/different course/);
    expect(await msg(redeem(s1, feeSarf, "SARFONLY"))).toBe("ok");
    expect((await fees(s1, "Sarf fee"))[0].d).toBe(25000);
  });

  it("one student uses a code once, and a fee takes one code", async () => {
    await make(owner, { code: "ONCE1000", label: "Once" });
    await make(owner, { code: "TWICE100", label: "Twice" });
    const a = await charge(s2, "Once fee A", 100000);
    const b = await charge(s2, "Once fee B", 100000);
    expect(await msg(redeem(s2, a, "ONCE1000"))).toBe("ok");
    expect(await msg(redeem(s2, b, "ONCE1000"))).toMatch(/already used this code/);
    expect(await msg(redeem(s2, a, "TWICE100"))).toMatch(/already been used on this fee/);
    expect((await fees(s2, "Once fee A"))[0].d).toBe(10000);
    expect((await fees(s2, "Once fee B"))[0].d).toBe(0);
  });

  it("refuses a fee that already has a discount from the academy", async () => {
    await make(owner, { code: "NEWCODE1", label: "New" });
    const fee = await charge(s3, "Already off", 100000, 1, { discount: 5000 });
    expect(await msg(redeem(s3, fee, "NEWCODE1"))).toMatch(/already has a discount/);
    expect((await fees(s3, "Already off"))[0].d).toBe(5000);
  });

  it("refuses once a payment has been sent or approved on the fee", async () => {
    await make(owner, { code: "PAYFIRST", label: "Pay first" });
    const fee = await charge(s4, "Paid fee", 100000, 2);
    await q(owner, `select record_fee_payment(p_fee=>$1,p_amount_paisa=>$2,p_method=>'cash',p_reference=>null,p_paid_on=>null,p_note=>null) id`, [fee, 20000]);
    expect(await msg(redeem(s4, fee, "PAYFIRST"))).toMatch(/payment has already been sent/);
    const second = (await su(`select id from student_fees where student_id=$1 and title='Paid fee' and installment_no=2`, [s4]))[0].id;
    expect(await msg(redeem(s4, second, "PAYFIRST"))).toMatch(/payment has already been sent/);
    expect((await fees(s4, "Paid fee")).every((x) => x.d === 0)).toBe(true);
  });

  it("refuses a cancelled fee, a suspended or former student, and a fee too small to discount", async () => {
    await make(owner, { code: "EDGE1000", label: "Edge" });
    const cancelled = await charge(s1, "Cancelled fee", 100000);
    await cancelFee(cancelled);
    expect(await msg(redeem(s1, cancelled, "EDGE1000"))).toMatch(/cancelled|not found/i);
    const tiny = await charge(s2, "Tiny fee", 150);
    expect(await msg(redeem(s2, tiny, "EDGE1000"))).toMatch(/too small/);
    const gone = await charge(s3, "Left fee", 100000);
    await db.query(`update memberships set status='suspended' where user_id=$1 and academy_id=$2`, [s3, academy]);
    expect(await msg(redeem(s3, gone, "EDGE1000"))).toMatch(/Only students of this academy/);
    await db.query(`update memberships set status='active' where user_id=$1 and academy_id=$2`, [s3, academy]);
  });
});

describe("limits, dates and cancelled fees", () => {
  it("stops when a code is used up, and gives the place back if a fee is cancelled", async () => {
    await make(owner, { code: "LIMIT2", label: "Two only", value: 10, max: 2 });
    const f1 = await charge(s1, "Limit fee 1", 100000);
    const f2 = await charge(s2, "Limit fee 2", 100000);
    const f3 = await charge(s3, "Limit fee 3", 100000);
    expect(await msg(redeem(s1, f1, "LIMIT2"))).toBe("ok");
    expect(await msg(redeem(s2, f2, "LIMIT2"))).toBe("ok");
    expect((await q(owner, `select state, used from coupon_list($1) where code='LIMIT2'`, [academy]))[0]).toMatchObject({ state: "used_up", used: 2 });
    expect(await msg(redeem(s3, f3, "LIMIT2"))).toMatch(/not valid or has expired/);
    await cancelFee(f1);
    expect((await q(owner, `select state, used, given_paisa from coupon_list($1) where code='LIMIT2'`, [academy]))[0]).toMatchObject({ state: "active", used: 1 });
    expect(await msg(redeem(s3, f3, "LIMIT2"))).toBe("ok");
  });

  it("works on its last day and not after", async () => {
    await make(owner, { code: "LASTDAY1", label: "Last day", until: today });
    const fee = await charge(s4, "Date fee", 100000);
    expect((await q(owner, `select state from coupon_list($1) where code='LASTDAY1'`, [academy]))[0].state).toBe("active");
    await su(`update coupons set valid_until = local_today() - 1 where code='LASTDAY1'`);
    expect((await q(owner, `select state from coupon_list($1) where code='LASTDAY1'`, [academy]))[0].state).toBe("expired");
    expect(await msg(redeem(s4, fee, "LASTDAY1"))).toMatch(/not valid or has expired/);
  });

  it("tells a student whether the academy has any code to use, and nobody else", async () => {
    expect((await q(s1, `select coupons_open($1) o`, [academy]))[0].o).toBe(true);
    expect((await q(outsider, `select coupons_open($1) o`, [academy]))[0].o).toBe(false);
    expect((await q(s1, `select coupons_open($1) o`, [other]))[0].o).toBe(false);
    expect(await msg(q(null, `select coupons_open($1) o`, [academy]))).toMatch(/permission denied/);
    await su(`update coupons set active=false where academy_id=$1`, [academy]);
    expect((await q(s1, `select coupons_open($1) o`, [academy]))[0].o).toBe(false);
    await su(`update coupons set active=true where academy_id=$1`, [academy]);
  });
});

describe("what the academy sees", () => {
  it("lists who used which code, with what they saved", async () => {
    const uses = await q(feesHelper, `select * from coupon_uses($1)`, [academy]);
    expect(uses.length).toBeGreaterThan(5);
    const pct = uses.find((u) => u.code === "PCT20");
    expect(pct).toMatchObject({ label: "Twenty percent", student_name: "s2", charge_title: "Three part fee", fees_count: 3 });
    expect(uses.every((u, i) => i === 0 || new Date(uses[i - 1].created_at) >= new Date(u.created_at))).toBe(true);
    expect((await q(owner, `select * from coupon_uses($1,2)`, [academy])).length).toBe(2);
    expect(await msg(q(otherOwner, `select * from coupon_uses($1)`, [academy]))).toMatch(/Not allowed/);
  });

  it("counts the total given on the list and leaves a record in the activity log", async () => {
    const pct = (await q(owner, `select * from coupon_list($1) where code='PCT20'`, [academy]))[0];
    expect(pct).toMatchObject({ used: 1, kind: "percent", value: 20 });
    // Each instalment is rounded on its own (33,334 + 33,333 + 33,333 at 20%), so the total is what the rows add up to.
    expect(Number(pct.given_paisa)).toBe(20001);
    expect((await fees(s2, "Three part fee")).reduce((s, x) => s + x.d, 0)).toBe(20001);
    expect((await row(`select count(*)::int c from audit_logs where action='coupon.redeemed' and academy_id=$1`, [academy])).c).toBeGreaterThan(5);
  });

  it("students cannot read the redemption table, and other academies see nothing", async () => {
    expect(await msg(q(s1, `select count(*) from coupon_redemptions`))).toMatch(/permission denied|^ok$/);
    expect((await q(s1, `select count(*)::int c from coupon_redemptions`).catch(() => [{ c: 0 }]))[0].c).toBe(0);
    expect((await q(otherOwner, `select count(*)::int c from coupon_redemptions where academy_id=$1`, [academy]))[0].c).toBe(0);
    expect((await q(otherOwner, `select count(*)::int c from coupons where academy_id=$1`, [academy]))[0].c).toBe(0);
  });

  it("the internal helpers are closed to signed-in users", async () => {
    const id = (await row(`select id from coupons where code='PCT20'`)).id;
    expect(await msg(q(owner, `select coupon_used($1)`, [id]))).toMatch(/permission denied/);
    expect(await msg(q(owner, `select coupon_state(c) from coupons c limit 1`))).toMatch(/permission denied/);
  });
});
