import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Fees are priced in US dollars (cents) and billed to each student in the currency of their own country at a rate locked on the fee.

let db: Db;
let owner: string, feesHelper: string, classesHelper: string, outsider: string;
let usStu: string, gbStu: string, caStu: string, pkStu: string, noCountry: string;
let academy: string, bOwner: string, academyB: string, bGb: string, bPk: string;
let today: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const row = async (sql: string, params: unknown[] = []) => (await su(sql, params))[0];
const arr = (ids: string[]) => `array[${ids.map((i) => `'${i}'`).join(",")}]::uuid[]`;
const day = (n: number) => { const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

const charge = (user: string | null, a: Record<string, unknown> = {}) => {
  const x = { academy, title: "Tuition", amount: 10000, due: day(10), students: [usStu] as string[], discount: 0, n: 1, mode: "local", ...a };
  return q(user, `select create_fees(p_academy=>$1,p_title=>$2,p_amount_paisa=>$3,p_due_on=>$4,p_students=>${arr(x.students as string[])},p_discount_paisa=>$5,p_installments=>$6,p_currency_mode=>$7) r`,
    [x.academy, x.title, x.amount, x.due, x.discount, x.n, x.mode]).then((r) => r[0].r as any);
};
const feeOf = async (student: string, title: string, no = 1) =>
  row(`select id, currency, rate::float8 rate, amount_paisa, discount_paisa from student_fees where student_id=$1 and title=$2 and installment_no=$3 and cancelled_at is null`, [student, title, no]);
const record = (user: string | null, fee: string, amount: number, method = "cash") =>
  q(user, `select record_fee_payment(p_fee=>$1,p_amount_paisa=>$2,p_method=>$3) id`, [fee, amount, method]);
const msg = (p: Promise<unknown>) => p.then(() => "ok", (e: Error) => e.message);

beforeAll(async () => {
  db = await createDb();
  [owner, feesHelper, classesHelper, outsider, usStu, gbStu, caStu, pkStu, noCountry, bOwner, bGb, bPk] = await Promise.all(
    ["owner", "feesHelper", "classesHelper", "outsider", "usStu", "gbStu", "caStu", "pkStu", "noCountry", "bOwner", "bGb", "bPk"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Currency Academy','currency-academy') r`))[0].r;
  academyB = (await q(bOwner, `select register_academy('Second Currency Academy','second-currency-academy') r`))[0].r;
  await db.exec(`update academies set status='active'`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values
       ($1,$2,'academy_admin',array['fees']), ($1,$3,'academy_admin',array['classes']),
       ($1,$4,'student',null), ($1,$5,'student',null), ($1,$6,'student',null), ($1,$7,'student',null), ($1,$8,'student',null),
       ($9,$10,'student',null), ($9,$11,'student',null)`,
    [academy, feesHelper, classesHelper, usStu, gbStu, caStu, pkStu, noCountry, academyB, bGb, bPk],
  );
  for (const [id, country] of [[usStu, "US"], [gbStu, "GB"], [caStu, "CA"], [pkStu, "PK"], [bGb, "GB"], [bPk, "PK"]] as const) {
    await db.query(`update profiles set country=$2 where id=$1`, [id, country]);
  }
  today = (await su(`select local_today()::text d`))[0].d;
});

describe("which currency a country pays in", () => {
  it("maps the main countries and falls back to dollars", async () => {
    const pairs: Array<[string | null, string]> = [["US", "USD"], ["GB", "GBP"], ["CA", "CAD"], ["AU", "AUD"], ["PK", "PKR"], ["DE", "EUR"], ["FR", "EUR"], ["AE", "AED"], ["BG", "EUR"], ["HU", "HUF"], ["RO", "RON"], ["SE", "SEK"], ["gb", "GBP"], ["ZZ", "USD"], ["JP", "USD"], ["", "USD"], [null, "USD"]];
    for (const [country, cur] of pairs) expect((await row(`select currency_for_country($1) c`, [country])).c, String(country)).toBe(cur);
  });

  it("lists the currencies an academy can bill in", async () => {
    const list = (await row(`select fee_currencies() l`)).l as string[];
    for (const c of ["USD", "GBP", "CAD", "EUR", "AUD", "PKR", "AED", "HUF", "RON"]) expect(list).toContain(c);
    expect(new Set(list).size).toBe(list.length);
  });

  it("writes amounts the way a person would", async () => {
    const f = async (minor: number, cur: string) => (await row(`select fmt_money($1::bigint,$2) t`, [minor, cur])).t;
    expect(await f(150000, "USD")).toBe("$1,500");
    expect(await f(150050, "USD")).toBe("$1,500.50");
    expect(await f(150000, "GBP")).toBe("\u00a31,500");
    expect(await f(150000, "CAD")).toBe("CA$1,500");
    expect(await f(150000, "PKR")).toBe("Rs 1,500");
    expect(await f(150000, "SEK")).toBe("SEK 1,500");
  });
});

describe("exchange rates", () => {
  it("only the academy's fee staff can set or read them", async () => {
    expect(await failure(owner, `select save_fee_rates($1,'{"GBP":0.8}'::jsonb)`, [academy])).toBeNull();
    expect(await failure(feesHelper, `select save_fee_rates($1,'{"GBP":0.8}'::jsonb)`, [academy])).toBeNull();
    for (const u of [classesHelper, usStu, outsider]) expect(await failure(u, `select save_fee_rates($1,'{"GBP":0.5}'::jsonb)`, [academy]), String(u)).toMatch(/Not allowed/);
    expect(await failure(null, `select save_fee_rates($1,'{"GBP":0.5}'::jsonb)`, [academy])).toMatch(/permission denied/);
    for (const u of [classesHelper, usStu, outsider]) expect(await failure(u, `select * from fee_rates($1)`, [academy]), String(u)).toMatch(/Not allowed/);
    expect((await q(feesHelper, `select * from fee_rates($1)`, [academy])).map((r) => r.currency)).toEqual(["GBP"]);
  });

  it("is refused a currency it does not know, a rate that is not a number, or one that is not believable", async () => {
    expect(await failure(owner, `select save_fee_rates($1,'{"XXX":2}'::jsonb)`, [academy])).toMatch(/not a currency/);
    expect(await failure(owner, `select save_fee_rates($1,'{"GBP":"high"}'::jsonb)`, [academy])).toMatch(/must be a number/);
    expect(await failure(owner, `select save_fee_rates($1,'{"GBP":0.0001}'::jsonb)`, [academy])).toMatch(/not believable/);
    expect(await failure(owner, `select save_fee_rates($1,'{"GBP":1000000}'::jsonb)`, [academy])).toMatch(/not believable/);
    expect(await failure(owner, `select save_fee_rates($1,'[1,2]'::jsonb)`, [academy])).toMatch(/list of currency/);
    expect(await failure(owner, `select save_fee_rates($1,'{"GBP":0.8}'::jsonb,'guess')`, [academy])).toMatch(/Unknown rate source/);
  });

  it("keeps the dollar out of the table and nobody writes the table directly", async () => {
    expect((await q(owner, `select save_fee_rates($1,'{"USD":2,"GBP":0.8}'::jsonb) n`, [academy]))[0].n).toBe(1);
    expect((await q(owner, `select currency from fee_rates($1)`, [academy])).map((r) => r.currency)).toEqual(["GBP"]);
    expect(await failure(owner, `insert into academy_fee_rates (academy_id,currency,per_usd) values ($1,'CAD',1.3)`, [academy])).toMatch(/permission denied/);
    expect(await failure(feesHelper, `update academy_fee_rates set per_usd=9 where academy_id=$1`, [academy])).toMatch(/permission denied/);
  });

  it("remembers whether a rate came from the live feed or was typed", async () => {
    await q(owner, `select save_fee_rates($1,'{"GBP":0.79}'::jsonb,'live')`, [academy]);
    expect((await q(owner, `select source,per_usd::float8 p from fee_rates($1) where currency='GBP'`, [academy]))[0]).toEqual({ source: "live", p: 0.79 });
    await q(owner, `select save_fee_rates($1,'{"GBP":0.8}'::jsonb,'manual')`, [academy]);
    expect((await q(owner, `select source,per_usd::float8 p from fee_rates($1) where currency='GBP'`, [academy]))[0]).toEqual({ source: "manual", p: 0.8 });
  });

  it("an academy cannot see another academy's rates", async () => {
    await q(bOwner, `select save_fee_rates($1,'{"GBP":0.5}'::jsonb)`, [academyB]);
    expect((await q(owner, `select per_usd::float8 p from fee_rates($1) where currency='GBP'`, [academy]))[0].p).toBe(0.8);
    expect(await failure(owner, `select * from fee_rates($1)`, [academyB])).toMatch(/Not allowed/);
    await q(bOwner, `select save_fee_rates($1,'{"GBP":0.8,"PKR":280}'::jsonb)`, [academyB]);
  });
});

describe("charging in each student's own currency", () => {
  it("asks for the missing rates by name and charges nobody", async () => {
    const e = await failure(owner, `select create_fees(p_academy=>$1,p_title=>'Needs rates',p_amount_paisa=>10000,p_due_on=>$2,p_students=>${arr([usStu, gbStu, caStu, pkStu])}) r`, [academy, day(10)]);
    expect(e).toMatch(/Set the exchange rate for CAD, PKR first/);
    expect((await row(`select count(*)::int n from student_fees where title='Needs rates'`)).n).toBe(0);
  });

  it("bills each student in their country's currency at the rate on the day", async () => {
    await q(owner, `select save_fee_rates($1,'{"GBP":0.8,"CAD":1.4,"PKR":280}'::jsonb)`, [academy]);
    const r = await charge(owner, { title: "June tuition", amount: 10000, students: [usStu, gbStu, caStu, pkStu, noCountry] });
    expect(r).toMatchObject({ students: 5, fees: 5, currencies: { USD: 2, GBP: 1, CAD: 1, PKR: 1 } });
    expect(await feeOf(usStu, "June tuition")).toMatchObject({ currency: "USD", rate: 1, amount_paisa: 10000 });
    expect(await feeOf(gbStu, "June tuition")).toMatchObject({ currency: "GBP", rate: 0.8, amount_paisa: 8000 });
    expect(await feeOf(caStu, "June tuition")).toMatchObject({ currency: "CAD", rate: 1.4, amount_paisa: 14000 });
    expect(await feeOf(pkStu, "June tuition")).toMatchObject({ currency: "PKR", rate: 280, amount_paisa: 2800000 });
    expect(await feeOf(noCountry, "June tuition")).toMatchObject({ currency: "USD", rate: 1, amount_paisa: 10000 });
  });

  it("locks the rate on the fee, so a later change only reaches new fees", async () => {
    await q(owner, `select save_fee_rates($1,'{"GBP":0.9}'::jsonb)`, [academy]);
    expect(await feeOf(gbStu, "June tuition")).toMatchObject({ currency: "GBP", rate: 0.8, amount_paisa: 8000 });
    await charge(owner, { title: "July tuition", amount: 10000, students: [gbStu] });
    expect(await feeOf(gbStu, "July tuition")).toMatchObject({ currency: "GBP", rate: 0.9, amount_paisa: 9000 });
    await q(owner, `select save_fee_rates($1,'{"GBP":0.8}'::jsonb)`, [academy]);
  });

  it("can bill everyone in dollars without needing any rate", async () => {
    const r = await charge(owner, { title: "Dollar fee", amount: 12345, students: [usStu, gbStu, caStu, pkStu], mode: "usd" });
    expect(r.currencies).toEqual({ USD: 4 });
    for (const s of [usStu, gbStu, caStu, pkStu]) expect(await feeOf(s, "Dollar fee")).toMatchObject({ currency: "USD", rate: 1, amount_paisa: 12345 });
  });

  it("splits instalments and a discount in the student's own currency without losing a cent", async () => {
    await charge(owner, { title: "Term", amount: 10000, students: [gbStu, pkStu], discount: 1000, n: 3 });
    for (const [s, cur, total, off] of [[gbStu, "GBP", 8000, 800], [pkStu, "PKR", 2800000, 280000]] as const) {
      const rows = await su(`select amount_paisa a, discount_paisa d, currency from student_fees where student_id=$1 and title='Term' order by installment_no`, [s]);
      expect(rows).toHaveLength(3);
      expect(rows.every((x) => x.currency === cur)).toBe(true);
      expect(rows.reduce((t, x) => t + x.a, 0)).toBe(total);
      expect(rows.reduce((t, x) => t + x.d, 0)).toBe(off);
      expect(rows.every((x) => x.d >= 0 && x.d < x.a)).toBe(true);
    }
  });

  it("refuses a price that would come to under 1.00 in a student's currency", async () => {
    const e = await failure(owner, `select create_fees(p_academy=>$1,p_title=>'Tiny',p_amount_paisa=>100,p_due_on=>$2,p_students=>${arr([gbStu])}) r`, [academy, day(10)]);
    expect(e).toMatch(/In GBP each instalment would come to less than 1\.00/);
    expect(await failure(owner, `select create_fees(p_academy=>$1,p_title=>'Tiny',p_amount_paisa=>100,p_due_on=>$2,p_students=>${arr([usStu])}) r`, [academy, day(10)])).toBeNull();
  });

  it("keeps the dollar price between $1 and $10,000 and the mode to the two known ones", async () => {
    const base = (amount: number, mode = "local") => failure(owner, `select create_fees(p_academy=>$1,p_title=>'Range',p_amount_paisa=>$2,p_due_on=>$3,p_students=>${arr([usStu])},p_currency_mode=>$4) r`, [academy, amount, day(10), mode]);
    expect(await base(99)).toMatch(/between \$1 and \$10,000/);
    expect(await base(1000001)).toMatch(/between \$1 and \$10,000/);
    expect(await base(10000, "euro")).toMatch(/own currency or in US dollars/);
  });

  it("only fee staff can charge", async () => {
    for (const u of [classesHelper, usStu, outsider]) expect(await failure(u, `select create_fees(p_academy=>$1,p_title=>'Nope',p_amount_paisa=>10000,p_due_on=>$2,p_students=>${arr([usStu])}) r`, [academy, day(10)]), String(u)).toMatch(/Not allowed/);
    expect(await failure(null, `select create_fees(p_academy=>$1,p_title=>'Nope',p_amount_paisa=>10000,p_due_on=>$2,p_students=>${arr([usStu])}) r`, [academy, day(10)])).toMatch(/permission denied/);
    expect(await failure(feesHelper, `select create_fees(p_academy=>$1,p_title=>'Helper fee',p_amount_paisa=>10000,p_due_on=>$2,p_students=>${arr([usStu])}) r`, [academy, day(10)])).toBeNull();
  });

  it("the check on the stored values refuses a bad currency code or rate", async () => {
    expect(await failure(owner, `update student_fees set currency='gbp' where title='June tuition'`)).toMatch(/permission denied/);
    expect(await su(`select 1 from student_fees where currency !~ '^[A-Z]{3}$' or rate <= 0`)).toHaveLength(0);
  });
});

describe("paying in the fee's own currency", () => {
  it("shows the amounts in the fee's currency in messages", async () => {
    const gb = (await feeOf(gbStu, "June tuition")).id;
    expect(await msg(record(owner, gb, 50, "cash"))).toMatch(/at least \u00a31/);
    await record(owner, gb, 5000, "cash");
    expect(await msg(record(owner, gb, 4000, "cash"))).toMatch(/Only \u00a330 is still owed/);
    const pk = (await feeOf(pkStu, "June tuition")).id;
    await record(owner, pk, 2000000, "cash");
    expect(await msg(record(owner, pk, 900000, "cash"))).toMatch(/Only Rs 8,000 is still owed/);
  });

  it("accepts the payment methods people use in the West and refuses an unknown one", async () => {
    const ca = (await feeOf(caStu, "June tuition")).id;
    for (const m of ["paypal", "wise", "zelle", "interac", "card", "bank_transfer", "payoneer"]) expect(await msg(record(owner, ca, 100, m)), m).toBe("ok");
    expect(await msg(record(owner, ca, 100, "barter"))).toMatch(/how it was paid/);
  });

  it("a student sees their own fees and receipt in their own currency", async () => {
    const mine = await q(gbStu, `select title,currency,amount_paisa,paid_paisa::int paid,balance_paisa::int bal from my_fees($1) where title='June tuition'`, [academy]);
    expect(mine).toEqual([{ title: "June tuition", currency: "GBP", amount_paisa: 8000, paid: 5000, bal: 3000 }]);
    const pay = (await row(`select id from fee_payments where student_id=$1 and amount_paisa=5000`, [gbStu])).id;
    const receipt = (await q(gbStu, `select get_receipt($1) r`, [pay]))[0].r;
    expect(receipt).toMatchObject({ currency: "GBP", amount_paisa: 5000, fee_net_paisa: 8000, fee_paid_paisa: 5000, fee_balance_paisa: 3000 });
    expect(await failure(usStu, `select get_receipt($1)`, [pay])).toMatch(/Receipt not found/);
  });

  it("the ledger tells fee staff each fee's currency and rate", async () => {
    const rows = await q(feesHelper, `select student_id,currency,rate::float8 rate from fee_ledger($1,null,null,null,null,null,null,500,0) where title='June tuition'`, [academy]);
    const by = Object.fromEntries(rows.map((r) => [r.student_id, r]));
    expect(by[gbStu]).toMatchObject({ currency: "GBP", rate: 0.8 });
    expect(by[pkStu]).toMatchObject({ currency: "PKR", rate: 280 });
    expect(by[usStu]).toMatchObject({ currency: "USD", rate: 1 });
    expect(await failure(classesHelper, `select * from fee_ledger($1,null,null,null,null,null,null,10,0)`, [academy])).toMatch(/Not allowed/);
  });

  it("an online attempt is in the fee's currency, for the student and in the staff list", async () => {
    expect(await msg(q(owner, `select save_gateway($1,'sandbox',true,'test','shop-1')`, [academy]))).toBe("ok");
    const gb = (await feeOf(gbStu, "June tuition")).id;
    const pk = (await feeOf(pkStu, "June tuition")).id;
    const gbAttempt = (await q(gbStu, `select start_online_payment($1,$2) r`, [gb, 1000]))[0].r;
    const pkAttempt = (await q(pkStu, `select start_online_payment($1,$2) r`, [pk, 100000]))[0].r;
    expect(gbAttempt).toMatchObject({ currency: "GBP", amount_paisa: 1000 });
    expect(pkAttempt).toMatchObject({ currency: "PKR", amount_paisa: 100000 });
    const list = await q(feesHelper, `select id, currency, amount_paisa from list_payment_intents($1)`, [academy]);
    const byId = Object.fromEntries(list.map((r) => [r.id, r]));
    expect(byId[gbAttempt.intent_id]).toMatchObject({ currency: "GBP", amount_paisa: 1000 });
    expect(byId[pkAttempt.intent_id]).toMatchObject({ currency: "PKR", amount_paisa: 100000 });
    expect(await failure(classesHelper, `select * from list_payment_intents($1)`, [academy])).toMatch(/Not allowed/);
  });
});

describe("totals are always in US dollars", () => {
  let gbFee: string, pkFee: string;

  it("adds up fees of different currencies in dollars", async () => {
    await charge(bOwner, { academy: academyB, title: "Spring", amount: 10000, students: [bGb, bPk], due: today });
    gbFee = (await row(`select id from student_fees where student_id=$1 and title='Spring'`, [bGb])).id;
    pkFee = (await row(`select id from student_fees where student_id=$1 and title='Spring'`, [bPk])).id;
    expect(await row(`select amount_paisa a, currency c from student_fees where id=$1`, [gbFee])).toEqual({ a: 8000, c: "GBP" });
    expect(await row(`select amount_paisa a, currency c from student_fees where id=$1`, [pkFee])).toEqual({ a: 2800000, c: "PKR" });
    const s = (await q(bOwner, `select * from fee_summary($1)`, [academyB]))[0];
    expect(Number(s.billed_paisa)).toBe(20000);
    expect(Number(s.collected_paisa)).toBe(0);
    expect(Number(s.outstanding_paisa)).toBe(20000);
  });

  it("counts a payment in the fee's currency back to dollars", async () => {
    await record(bOwner, gbFee, 4000, "cash");        // 40.00 pounds at 0.8 is 50 dollars
    await record(bOwner, pkFee, 1400000, "cash");     // 14,000 rupees at 280 is 50 dollars
    const s = (await q(bOwner, `select * from fee_summary($1)`, [academyB]))[0];
    expect(Number(s.collected_paisa)).toBe(10000);
    expect(Number(s.outstanding_paisa)).toBe(10000);
    expect(Number(s.overdue_paisa)).toBe(0);
    const m = (await q(bOwner, `select * from fee_monthly($1,3)`, [academyB])).at(-1);
    expect(Number(m.billed_paisa)).toBe(20000);
    expect(Number(m.collected_paisa)).toBe(10000);
  });

  it("works out what is overdue in dollars too", async () => {
    await su(`update student_fees set due_on = local_today() - 5 where id=$1`, [pkFee]);
    const s = (await q(bOwner, `select * from fee_summary($1)`, [academyB]))[0];
    expect(Number(s.overdue_paisa)).toBe(5000);       // 14,000 rupees still owed at 280 is 50 dollars
    expect(s.overdue_students).toBe(1);
    const ins = (await q(bOwner, `select academy_insights($1) r`, [academyB]))[0].r;
    expect(JSON.stringify(ins)).toContain("5000");
  });

  it("nobody outside the academy's fee staff can read them", async () => {
    for (const u of [bGb, classesHelper, owner]) expect(await failure(u, `select * from fee_summary($1)`, [academyB]), String(u)).toMatch(/Not allowed/);
  });
});

describe("discount codes in dollars", () => {
  it("takes a fixed code off in the student's own currency and counts it back in dollars", async () => {
    await q(owner, `select create_coupon($1,'TWENTY20','Twenty dollars','fixed',2000)`, [academy]);
    await charge(owner, { title: "Coupon fee", amount: 10000, students: [gbStu, pkStu, usStu] });
    const gb = (await feeOf(gbStu, "Coupon fee")).id;
    const r = (await q(gbStu, `select redeem_coupon($1,'TWENTY20') r`, [gb]))[0].r;
    expect(r).toMatchObject({ discount_paisa: 1600, currency: "GBP" });
    expect(await row(`select discount_paisa d from student_fees where id=$1`, [gb])).toEqual({ d: 1600 });
    const pk = (await feeOf(pkStu, "Coupon fee")).id;
    expect((await q(pkStu, `select redeem_coupon($1,'TWENTY20') r`, [pk]))[0].r).toMatchObject({ discount_paisa: 560000, currency: "PKR" });
    const us = (await feeOf(usStu, "Coupon fee")).id;
    expect((await q(usStu, `select redeem_coupon($1,'TWENTY20') r`, [us]))[0].r).toMatchObject({ discount_paisa: 2000, currency: "USD" });
    const given = (await q(owner, `select given_paisa::int g, used from coupon_list($1) where code='TWENTY20'`, [academy]))[0];
    expect(given).toEqual({ g: 6000, used: 3 });
  });

  it("a percentage code is the same share in any currency", async () => {
    await q(owner, `select create_coupon($1,'TENOFF10','Ten percent','percent',10)`, [academy]);
    await charge(owner, { title: "Percent fee", amount: 10000, students: [caStu] });
    const ca = (await feeOf(caStu, "Percent fee")).id;
    expect((await q(caStu, `select redeem_coupon($1,'TENOFF10') r`, [ca]))[0].r).toMatchObject({ discount_paisa: 1400, currency: "CAD" });
  });

  it("keeps the fixed amount between $1 and $10,000", async () => {
    expect(await failure(owner, `select create_coupon($1,'TOOSMALL1','Small','fixed',99)`, [academy])).toMatch(/between \$1 and \$10,000/);
    expect(await failure(owner, `select create_coupon($1,'TOOBIG001','Big','fixed',1000001)`, [academy])).toMatch(/between \$1 and \$10,000/);
    expect(await failure(owner, `select create_coupon($1,'JUSTRIGHT','Right','fixed',1000000)`, [academy])).toBeNull();
  });
});
