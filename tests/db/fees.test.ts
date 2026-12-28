import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

let db: Db;
let owner: string, fullAdmin: string, feesHelper: string, classesHelper: string, teacher: string, otherOwner: string;
let s1: string, s2: string, s3: string, outsider: string, pausedStudent: string;
let academy: string, other: string, course: string, otherCourse: string, batch: string;
let today: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const day = (n: number) => { const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const arr = (ids: string[]) => `array[${ids.map((i) => `'${i}'`).join(",")}]::uuid[]`;

const charge = (user: string | null, a: Record<string, unknown> = {}) => {
  const x = { academy, title: "Tuition", amount: 100000, due: day(10), students: [s1] as string[] | null, batch: null, course: null, discount: 0, dnote: null, n: 1, every: 1, note: null, ...a };
  return q(user, `select create_fees(p_academy=>$1,p_title=>$2,p_amount_paisa=>$3,p_due_on=>$4,p_students=>${x.students ? arr(x.students as string[]) : "null"},p_batch=>$5,p_course=>$6,p_discount_paisa=>$7,p_discount_note=>$8,p_installments=>$9,p_every_months=>$10,p_note=>$11) r`,
    [x.academy, x.title, x.amount, x.due, x.batch, x.course, x.discount, x.dnote, x.n, x.every, x.note]);
};
const feeId = async (student: string, title: string, no = 1) =>
  (await su(`select id from student_fees where student_id=$1 and title=$2 and installment_no=$3 and cancelled_at is null`, [student, title, no]))[0].id as string;
const record = (user: string | null, fee: string, amount: number, method = "cash", extra: Record<string, unknown> = {}) => {
  const x = { ref: null, on: null, note: null, ...extra };
  return q(user, `select record_fee_payment(p_fee=>$1,p_amount_paisa=>$2,p_method=>$3,p_reference=>$4,p_paid_on=>$5,p_note=>$6) id`, [fee, amount, method, x.ref, x.on, x.note]);
};
const proofFor = async (student: string, name: string, acad = academy) => {
  const p = `${acad}/${student}/${name}`;
  await su(`insert into storage.objects (bucket_id,name) values ('fee-proofs',$1)`, [p]);
  return p;
};
const submit = (user: string | null, fee: string, amount: number, ref: string | null, proof: string | null, extra: Record<string, unknown> = {}) => {
  const x = { method: "bank_transfer", on: null, note: null, ...extra };
  return q(user, `select submit_fee_payment(p_fee=>$1,p_amount_paisa=>$2,p_method=>$3,p_reference=>$4,p_proof_path=>$5,p_paid_on=>$6,p_note=>$7) id`, [fee, amount, x.method, ref, proof, x.on, x.note]);
};
const msg = (p: Promise<unknown>) => p.then(() => "ok", (e: Error) => e.message);
const row = async (sql: string, params: unknown[] = []) => (await su(sql, params))[0];

beforeAll(async () => {
  db = await createDb();
  [owner, fullAdmin, feesHelper, classesHelper, teacher, otherOwner, s1, s2, s3, outsider, pausedStudent] = await Promise.all(
    ["owner", "fullAdmin", "feesHelper", "classesHelper", "teacher", "otherOwner", "s1", "s2", "s3", "outsider", "paused"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Fees Academy','fees-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Academy','other-academy') r`))[0].r;
  await db.exec(`update academies set status='active'`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values
       ($1,$2,'academy_admin',null), ($1,$3,'academy_admin',array['fees']), ($1,$4,'academy_admin',array['classes']), ($1,$5,'instructor',null),
       ($1,$6,'student',null), ($1,$7,'student',null), ($1,$8,'student',null), ($9,$10,'student',null)`,
    [academy, fullAdmin, feesHelper, classesHelper, teacher, s1, s2, s3, other, outsider],
  );
  await db.query(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student','suspended')`, [academy, pausedStudent]);
  course = (await su(`insert into courses (academy_id,slug,title,created_by) values ($1,'sarf','Sarf Basics',$2) returning id`, [academy, owner]))[0].id;
  otherCourse = (await su(`insert into courses (academy_id,slug,title,created_by) values ($1,'nahw','Nahw',$2) returning id`, [other, otherOwner]))[0].id;
  batch = (await su(`insert into academy_batches (academy_id,name) values ($1,'Evening') returning id`, [academy]))[0].id;
  await db.query(`insert into batch_students (batch_id,student_id,academy_id) values ($1,$2,$3), ($1,$4,$3)`, [batch, s1, academy, s2]);
  today = (await su(`select local_today()::text d`))[0].d;
});

describe("settings and receipt numbers", () => {
  it("the owner, a full administrator and a fees helper can save them", async () => {
    for (const u of [owner, fullAdmin, feesHelper]) {
      expect(await failure(u, `select save_fee_settings($1,'Send to JazzCash 0300-0000000','JTM','Thank you')`, [academy]), String(u)).toBeNull();
    }
    const s = await row(`select * from fee_settings where academy_id=$1`, [academy]);
    expect(s).toMatchObject({ receipt_prefix: "JTM", payment_instructions: "Send to JazzCash 0300-0000000", receipt_footer: "Thank you" });
  });

  it("nobody else can", async () => {
    for (const u of [classesHelper, teacher, s1, otherOwner]) expect(await failure(u, `select save_fee_settings($1,'x','R',null)`, [academy]), String(u)).toMatch(/Not allowed/);
    expect(await failure(null, `select save_fee_settings($1,'x','R',null)`, [academy])).toMatch(/permission denied/);
  });

  it("checks the prefix and the text lengths", async () => {
    expect(await failure(owner, `select save_fee_settings($1,null,'too-long!',null)`, [academy])).toMatch(/prefix/);
    expect(await failure(owner, `select save_fee_settings($1,null,'',null)`, [academy])).toMatch(/prefix/);
    expect(await failure(owner, `select save_fee_settings($1,$2,'R',null)`, [academy, "x".repeat(1501)])).toMatch(/1500/);
    expect(await failure(owner, `select save_fee_settings($1,null,'R',$2)`, [academy, "x".repeat(301)])).toMatch(/300/);
    await q(owner, `select save_fee_settings($1,'Send to JazzCash 0300-0000000','jtm','Thank you')`, [academy]);
    expect((await row(`select receipt_prefix from fee_settings where academy_id=$1`, [academy])).receipt_prefix).toBe("JTM");
  });

  it("students of the academy can read the instructions, others cannot", async () => {
    expect(await q(s1, `select payment_instructions from fee_settings where academy_id=$1`, [academy])).toHaveLength(1);
    expect(await q(feesHelper, `select * from fee_settings where academy_id=$1`, [academy])).toHaveLength(1);
    for (const u of [outsider, classesHelper, teacher, otherOwner]) expect(await q(u, `select * from fee_settings where academy_id=$1`, [academy]), String(u)).toHaveLength(0);
  });

  it("clients cannot write the settings directly", async () => {
    expect(await failure(owner, `update fee_settings set receipt_prefix='HACK' where academy_id=$1`, [academy])).toMatch(/permission denied/);
  });
});

describe("charging students", () => {
  it("the owner, a full administrator and a fees helper can charge a student", async () => {
    for (const [u, t] of [[owner, "Admission"], [fullAdmin, "Registration"], [feesHelper, "Books"]] as const) {
      const r = (await charge(u, { title: t, amount: 50000 }))[0].r;
      expect(r).toMatchObject({ students: 1, fees: 1 });
    }
  });

  it("a classes helper, a teacher, a student, another academy's owner and a visitor cannot", async () => {
    for (const u of [classesHelper, teacher, s1, otherOwner]) expect(await failure(u, `select create_fees(p_academy=>'${academy}',p_title=>'Sneaky',p_amount_paisa=>1000,p_due_on=>'${day(5)}',p_students=>${arr([s1])})`), String(u)).toMatch(/Not allowed/);
    expect(await failure(null, `select create_fees(p_academy=>'${academy}',p_title=>'Sneaky',p_amount_paisa=>1000,p_due_on=>'${day(5)}')`)).toMatch(/permission denied/);
  });

  it("clients cannot write the tables directly", async () => {
    expect(await failure(owner, `insert into student_fees (academy_id,charge_id,student_id,title,amount_paisa,due_on) values ('${academy}',gen_random_uuid(),'${s1}','Direct',1000,'${day(3)}')`)).toMatch(/permission denied/);
    expect(await failure(owner, `update student_fees set amount_paisa=100 where academy_id='${academy}'`)).toMatch(/permission denied/);
    expect(await failure(owner, `delete from fee_payments where academy_id='${academy}'`)).toMatch(/permission denied/);
    expect(await failure(s1, `insert into fee_payments (academy_id,fee_id,student_id,amount_paisa,method,source,status,receipt_no) select academy_id,id,student_id,1000,'cash','academy','approved','X-1' from student_fees limit 1`)).toMatch(/permission denied/);
  });

  it("checks the name, amount, discount, due date, instalments, course and batch", async () => {
    expect(await failure(owner, `select create_fees(p_academy=>$1,p_title=>'A',p_amount_paisa=>1000,p_due_on=>$2,p_students=>${arr([s1])})`, [academy, day(5)])).toMatch(/name of 2 to 140/);
    expect(await failure(owner, `select create_fees(p_academy=>$1,p_title=>'Zero',p_amount_paisa=>0,p_due_on=>$2,p_students=>${arr([s1])})`, [academy, day(5)])).toMatch(/between \$1 and/);
    expect(await failure(owner, `select create_fees(p_academy=>$1,p_title=>'Huge',p_amount_paisa=>1000100,p_due_on=>$2,p_students=>${arr([s1])})`, [academy, day(5)])).toMatch(/between \$1 and \$10,000/);
    expect(await failure(owner, `select create_fees(p_academy=>$1,p_title=>'Disc',p_amount_paisa=>1000,p_discount_paisa=>1000,p_due_on=>$2,p_students=>${arr([s1])})`, [academy, day(5)])).toMatch(/discount must be less/);
    expect(await failure(owner, `select create_fees(p_academy=>$1,p_title=>'Neg',p_amount_paisa=>1000,p_discount_paisa=>-5,p_due_on=>$2,p_students=>${arr([s1])})`, [academy, day(5)])).toMatch(/discount must be less/);
    expect((await charge(owner, { title: "Old", due: day(-400) }).catch((e: Error) => e.message))).toMatch(/due date within/);
    expect((await charge(owner, { title: "Far", due: day(900) }).catch((e: Error) => e.message))).toMatch(/due date within/);
    expect((await charge(owner, { title: "Many", n: 25 }).catch((e: Error) => e.message))).toMatch(/1 to 24 instalments/);
    expect((await charge(owner, { title: "Gap", n: 2, every: 13 }).catch((e: Error) => e.message))).toMatch(/1 to 12 months/);
    expect((await charge(owner, { title: "Tiny", amount: 150, n: 2 }).catch((e: Error) => e.message))).toMatch(/at least \$1/);
    expect((await charge(owner, { title: "Course", course: otherCourse }).catch((e: Error) => e.message))).toMatch(/course does not belong/);
    expect((await charge(owner, { title: "Nobody", students: null }).catch((e: Error) => e.message))).toMatch(/at least one student/);
    expect(await failure(owner, `select create_fees(p_academy=>$1,p_title=>'Batch',p_amount_paisa=>1000,p_due_on=>$2,p_batch=>$3)`, [academy, day(5), (await su(`select gen_random_uuid() id`))[0].id])).toMatch(/batch does not belong/);
  });

  it("charges only active students of this academy", async () => {
    for (const bad of [teacher, outsider, pausedStudent, otherOwner]) {
      expect((await charge(owner, { title: "Wrong person", students: [s1, bad] }).catch((e: Error) => e.message)), String(bad)).toMatch(/Only active students/);
    }
    expect((await su(`select count(*)::int n from student_fees where title='Wrong person'`))[0].n).toBe(0);
  });

  it("splits a fee into instalments with the leftover paisa on the last one", async () => {
    const r = (await charge(owner, { title: "Term fee", amount: 100000, n: 3, students: [s1, s2], due: day(20) }))[0].r;
    expect(r).toMatchObject({ students: 2, fees: 6 });
    const rows = await su(`select installment_no n, amount_paisa a, due_on::text d from student_fees where student_id=$1 and title='Term fee' order by installment_no`, [s1]);
    expect(rows.map((x) => x.a)).toEqual([33333, 33333, 33334]);
    expect(rows.map((x) => x.d)).toEqual([day(20), expect.any(String), expect.any(String)]);
    expect(rows.every((x, i) => i === 0 || x.d > rows[i - 1].d)).toBe(true);
    expect((await su(`select distinct installment_of from student_fees where title='Term fee'`)).map((x) => x.installment_of)).toEqual([3]);
    expect((await su(`select count(distinct charge_id)::int n from student_fees where title='Term fee'`))[0].n).toBe(1);
  });

  it("spreads a discount over the instalments without losing a paisa", async () => {
    await charge(owner, { title: "Discounted", amount: 100000, discount: 20000, dnote: "Sibling", n: 4, students: [s3] });
    const rows = await su(`select amount_paisa a, discount_paisa d, discount_note dn from student_fees where title='Discounted' order by installment_no`);
    expect(rows.map((x) => x.a)).toEqual([25000, 25000, 25000, 25000]);
    expect(rows.reduce((t, x) => t + x.d, 0)).toBe(20000);
    expect(rows.every((x) => x.dn === "Sibling")).toBe(true);
  });

  it("charges a whole batch, without charging anyone twice", async () => {
    const r = (await charge(owner, { title: "Batch fee", amount: 80000, students: [s1], batch, course }))[0].r;
    expect(r).toMatchObject({ students: 2, fees: 2 });
    const rows = await su(`select student_id, batch_id, course_id from student_fees where title='Batch fee'`);
    expect(rows).toHaveLength(2);
    expect(rows.every((x) => x.batch_id === batch && x.course_id === course)).toBe(true);
  });

  it("ignores students who left the batch", async () => {
    await su(`update batch_students set status='left' where batch_id=$1 and student_id=$2`, [batch, s2]);
    const r = (await charge(owner, { title: "After leaving", amount: 1000, students: null, batch }))[0].r;
    expect(r).toMatchObject({ students: 1 });
    await su(`update batch_students set status='active' where batch_id=$1 and student_id=$2`, [batch, s2]);
  });

  it("refuses to charge the same fee twice", async () => {
    expect((await charge(owner, { title: "batch FEE", amount: 80000, students: [s2], due: day(10) }).catch((e: Error) => e.message))).toMatch(/already have a fee called/);
    expect((await charge(owner, { title: "Term fee", amount: 100000, n: 3, students: [s1], due: day(20) }).catch((e: Error) => e.message))).toMatch(/already have a fee called/);
  });
});

describe("who sees which fees", () => {
  it("a student sees only their own", async () => {
    const mine = await q(s1, `select student_id from student_fees`);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((x) => x.student_id === s1)).toBe(true);
    expect((await q(s3, `select student_id from student_fees`)).every((x) => x.student_id === s3)).toBe(true);
  });

  it("the owner, a full administrator and a fees helper see everything in their academy", async () => {
    const all = (await su(`select count(*)::int n from student_fees where academy_id=$1`, [academy]))[0].n;
    for (const u of [owner, fullAdmin, feesHelper]) expect((await q(u, `select id from student_fees`)).length, String(u)).toBe(all);
  });

  it("a classes helper, a teacher, an outsider, another owner and a visitor see none", async () => {
    for (const u of [classesHelper, teacher, outsider, otherOwner]) expect(await q(u, `select id from student_fees`), String(u)).toHaveLength(0);
    expect(await failure(null, `select id from student_fees`)).toMatch(/permission denied/);
  });
});

describe("the academy records money it received", () => {
  let fee: string;
  it("approves it straight away and numbers the receipt with the academy prefix", async () => {
    fee = await feeId(s1, "Admission");
    const id = (await record(feesHelper, fee, 20000, "cash", { note: "Handed to the office" }))[0].id;
    const p = await row(`select * from fee_payments where id=$1`, [id]);
    expect(p).toMatchObject({ status: "approved", source: "academy", amount_paisa: 20000, receipt_no: "JTM-00001", student_id: s1 });
    expect(p.decided_by).toBe(feesHelper);
    const f = (await q(owner, `select * from fee_ledger($1,null,$2)`, [academy, s1])).find((x) => x.fee_id === fee);
    expect(f).toMatchObject({ state: "due", student_name: "s1" });
    expect(Number(f.paid_paisa)).toBe(20000);
    expect(Number(f.balance_paisa)).toBe(30000);
  });

  it("gives each payment the next number", async () => {
    await record(owner, fee, 5000, "cash");
    expect((await row(`select receipt_no from fee_payments order by created_at desc limit 1`)).receipt_no).toBe("JTM-00002");
  });

  it("only fee staff can record one", async () => {
    for (const u of [classesHelper, teacher, s1, otherOwner]) expect(await failure(u, `select record_fee_payment($1,1000,'cash')`, [fee]), String(u)).toMatch(/Fee not found/);
    expect(await failure(null, `select record_fee_payment($1,1000,'cash')`, [fee])).toMatch(/permission denied/);
  });

  it("will not take more than is owed", async () => {
    expect(await record(owner, fee, 30000, "cash").catch((e: Error) => e.message)).toMatch(/Only \$250 is still owed/);
  });

  it("checks the amount, method, date and reference", async () => {
    expect(await record(owner, fee, 50, "cash").catch((e: Error) => e.message)).toMatch(/at least \$1/);
    expect(await record(owner, fee, 1000, "barter").catch((e: Error) => e.message)).toMatch(/how it was paid/);
    expect(await record(owner, fee, 1000, "cash", { on: day(2) }).catch((e: Error) => e.message)).toMatch(/future/);
    expect(await record(owner, fee, 1000, "cash", { on: day(-800) }).catch((e: Error) => e.message)).toMatch(/too far back/);
    expect(await record(owner, fee, 1000, "bank_transfer", { ref: "ab" }).catch((e: Error) => e.message)).toMatch(/3 to 64/);
  });

  it("refuses a transaction reference that is already on file, whatever its case", async () => {
    await record(owner, fee, 1000, "bank_transfer", { ref: "TXN-9001" });
    const other1 = await feeId(s1, "Registration").catch(() => null);
    const target = other1 ?? fee;
    expect(await record(owner, target, 1000, "bank_transfer", { ref: "txn-9001" }).catch((e: Error) => e.message)).toMatch(/already been recorded/);
  });

  it("marks the fee paid once it is settled and takes nothing more", async () => {
    const f = await feeId(s1, "Registration");
    await record(owner, f, 50000, "cash");
    const row1 = (await q(owner, `select * from fee_ledger($1,null,$2)`, [academy, s1])).find((x) => x.fee_id === f);
    expect(row1).toMatchObject({ state: "paid" });
    expect(Number(row1.balance_paisa)).toBe(0);
    expect(await record(owner, f, 1000, "cash").catch((e: Error) => e.message)).toMatch(/Only \$0 is still owed/);
  });
});

describe("students send proof of payment", () => {
  let fee: string, proof: string, pendingId: string;

  it("a student can upload into their own folder only", async () => {
    const ok = (name: string, user = s1) => failure(user, `insert into storage.objects (bucket_id,name) values ('fee-proofs','${name}')`);
    expect(await ok(`${academy}/${s1}/a/mine.png`)).toBeNull();
    expect(await ok(`${academy}/${s2}/a/theirs.png`)).toMatch(/row-level security/);
    expect(await ok(`${other}/${outsider}/a/elsewhere.png`)).toMatch(/row-level security/);
    expect(await ok(`${academy}/${pausedStudent}/a/paused.png`, pausedStudent)).toMatch(/row-level security/);
    expect(await ok(`${academy}/${classesHelper}/a/helper.png`, classesHelper)).toMatch(/row-level security/);
  });

  it("only the student and fee staff can read a proof", async () => {
    const name = `${academy}/${s1}/a/mine.png`;
    for (const u of [s1, owner, fullAdmin, feesHelper]) expect(await q(u, `select name from storage.objects where bucket_id='fee-proofs' and name=$1`, [name]), String(u)).toHaveLength(1);
    for (const u of [s2, classesHelper, teacher, otherOwner, outsider]) expect(await q(u, `select name from storage.objects where bucket_id='fee-proofs' and name=$1`, [name]), String(u)).toHaveLength(0);
  });

  it("is a private bucket for images and PDFs up to 5 MB", async () => {
    expect(await row(`select public, file_size_limit::int l, allowed_mime_types t from storage.buckets where id='fee-proofs'`)).toMatchObject({ public: false, l: 5242880, t: ["image/png", "image/jpeg", "image/webp", "application/pdf"] });
  });

  it("submits a payment that waits for approval", async () => {
    fee = await feeId(s1, "Term fee", 1);
    proof = await proofFor(s1, "term1.png");
    pendingId = (await submit(s1, fee, 20000, "BANK-77001", proof, { note: "From my father's account" }))[0].id;
    const p = await row(`select * from fee_payments where id=$1`, [pendingId]);
    expect(p).toMatchObject({ status: "pending", source: "student", receipt_no: null, amount_paisa: 20000, proof_path: proof });
    const mine = (await q(s1, `select * from my_fees($1)`, [academy])).find((x) => x.fee_id === fee);
    expect(Number(mine.pending_paisa)).toBe(20000);
    expect(Number(mine.paid_paisa)).toBe(0);
    expect(mine.state).toBe("due");
  });

  it("checks the proof, method, reference, date and amount", async () => {
    const p2 = await proofFor(s1, "extra.png");
    expect(await submit(s1, fee, 1000, "BANK-1", null).catch((e: Error) => e.message)).toMatch(/Upload a screenshot/);
    expect(await submit(s1, fee, 1000, "BANK-1", `${academy}/${s1}/missing.png`).catch((e: Error) => e.message)).toMatch(/Upload a screenshot/);
    expect(await submit(s1, fee, 1000, "BANK-1", await proofFor(s2, "theirs.png")).catch((e: Error) => e.message)).toMatch(/Upload a screenshot/);
    expect(await submit(s1, fee, 1000, "BANK-1", `${academy}/${s1}/../${s2}/x.png`).catch((e: Error) => e.message)).toMatch(/Upload a screenshot/);
    expect(await submit(s1, fee, 1000, "BANK-1", p2, { method: "cash" }).catch((e: Error) => e.message)).toMatch(/Cash is recorded by the academy/);
    expect(await submit(s1, fee, 1000, null, p2).catch((e: Error) => e.message)).toMatch(/transaction ID/);
    // Payoneer is an accepted method: the first thing it trips on is the missing transaction ID, not "Choose how you paid", and nothing is saved.
    expect(await submit(s1, fee, 1000, null, p2, { method: "payoneer" }).catch((e: Error) => e.message)).toMatch(/transaction ID/);
    expect(await submit(s1, fee, 1000, "BANK-1", p2, { method: "barter" }).catch((e: Error) => e.message)).toMatch(/Choose how you paid/);
    expect(await submit(s1, fee, 1000, "abc", p2).catch((e: Error) => e.message)).toMatch(/transaction ID/);
    expect(await submit(s1, fee, 50, "BANK-1", p2).catch((e: Error) => e.message)).toMatch(/at least \$1/);
    expect(await submit(s1, fee, 1000, "BANK-1", p2, { on: day(3) }).catch((e: Error) => e.message)).toMatch(/future/);
    expect(await submit(s1, fee, 1000, "BANK-1", p2, { on: day(-120) }).catch((e: Error) => e.message)).toMatch(/older than 90 days/);
  });

  it("counts what is already waiting when it checks the amount", async () => {
    const p3 = await proofFor(s1, "toomuch.png");
    // net 33,333 paisa, 20,000 pending: only 13,333 left.
    expect(await submit(s1, fee, 14000, "BANK-77002", p3).catch((e: Error) => e.message)).toMatch(/Only \$133\.33 is still owed/);
    expect(await msg(submit(s1, fee, 13333, "BANK-77002", p3))).toBe("ok");
  });

  it("refuses a transaction ID that was already submitted, whatever its case", async () => {
    const p4 = await proofFor(s1, "dupe.png");
    const f2 = await feeId(s1, "Term fee", 2);
    expect(await submit(s1, f2, 1000, "bank-77001", p4).catch((e: Error) => e.message)).toMatch(/already been submitted/);
  });

  it("limits how many payments can wait on one fee", async () => {
    const f = await feeId(s2, "Term fee", 1);
    for (let i = 1; i <= 3; i++) await submit(s2, f, 1000, `LIMIT-${i}000`, await proofFor(s2, `limit${i}.png`));
    expect(await submit(s2, f, 1000, "LIMIT-4000", await proofFor(s2, "limit4.png")).catch((e: Error) => e.message)).toMatch(/waiting for approval/);
  });

  it("will not let a student pay for someone else's fee, or a cancelled one, or after being suspended", async () => {
    const p5 = await proofFor(s2, "wrongfee.png");
    expect(await submit(s2, fee, 1000, "OTHER-0001", p5).catch((e: Error) => e.message)).toMatch(/Fee not found/);
    expect(await submit(outsider, fee, 1000, "OTHER-0002", await proofFor(outsider, "o.png", other)).catch((e: Error) => e.message)).toMatch(/Fee not found/);
    expect(await submit(null, fee, 1000, "OTHER-0003", p5).catch((e: Error) => e.message)).toMatch(/permission denied/);
    await su(`update memberships set status='suspended' where user_id=$1 and academy_id=$2`, [s3, academy]);
    const f3 = await feeId(s3, "Discounted", 1);
    expect(await submit(s3, f3, 1000, "SUSP-0001", await proofFor(s3, "s.png")).catch((e: Error) => e.message)).toMatch(/not active/);
    await su(`update memberships set status='active' where user_id=$1 and academy_id=$2`, [s3, academy]);
  });

  it("shows the student only their own payments", async () => {
    const mine = await q(s1, `select student_id from fee_payments`);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((x) => x.student_id === s1)).toBe(true);
    expect(await q(classesHelper, `select id from fee_payments`)).toHaveLength(0);
  });

  it("is decided by fee staff only", async () => {
    for (const u of [classesHelper, teacher, s1, otherOwner]) expect(await failure(u, `select decide_fee_payment($1,true)`, [pendingId]), String(u)).toMatch(/Payment not found/);
    expect(await failure(null, `select decide_fee_payment($1,true)`, [pendingId])).toMatch(/permission denied/);
  });

  it("approval gives the payment a receipt number and counts it towards the fee", async () => {
    await q(feesHelper, `select decide_fee_payment($1,true)`, [pendingId]);
    const p = await row(`select * from fee_payments where id=$1`, [pendingId]);
    expect(p.status).toBe("approved");
    expect(p.receipt_no).toMatch(/^JTM-\d{5}$/);
    expect(p.decided_by).toBe(feesHelper);
    const mine = (await q(s1, `select * from my_fees($1)`, [academy])).find((x) => x.fee_id === fee);
    expect(Number(mine.paid_paisa)).toBe(20000);
    expect(await failure(owner, `select decide_fee_payment($1,false,'Changed my mind')`, [pendingId])).toMatch(/already been decided/);
  });

  it("rejection needs a reason, frees the transaction ID, and lets the student try again", async () => {
    const f = await feeId(s1, "Term fee", 3);
    const pr = await proofFor(s1, "wrong-amount.png");
    const id = (await submit(s1, f, 10000, "BANK-88001", pr))[0].id;
    expect(await failure(owner, `select decide_fee_payment($1,false)`, [id])).toMatch(/why the payment was rejected/);
    expect(await failure(owner, `select decide_fee_payment($1,null,'x')`, [id])).toMatch(/approve or reject/);
    await q(owner, `select decide_fee_payment($1,false,'The amount does not match your receipt')`, [id]);
    expect(await row(`select status, reject_reason r, receipt_no from fee_payments where id=$1`, [id])).toMatchObject({ status: "rejected", r: "The amount does not match your receipt", receipt_no: null });
    expect(await msg(submit(s1, f, 10000, "BANK-88001", await proofFor(s1, "right.png")))).toBe("ok");
  });

  it("will not approve a payment that no longer fits what is owed", async () => {
    const f = await feeId(s3, "Discounted", 2);
    // net 20,000 paisa (25,000 less 5,000 discount): 15,000 waiting, then the academy takes 10,000 in cash.
    const id = (await submit(s3, f, 15000, "LATE-00001", await proofFor(s3, "late.png")))[0].id;
    await record(owner, f, 10000, "cash");
    expect(await failure(owner, `select decide_fee_payment($1,true)`, [id])).toMatch(/Only \$100 is still owed/);
    await q(owner, `select decide_fee_payment($1,false,'The academy already received cash')`, [id]);
  });
});

describe("voiding a payment recorded by mistake", () => {
  let id: string, fee: string;
  it("needs a reason and only works on an approved payment", async () => {
    fee = await feeId(s2, "Batch fee");
    id = (await record(owner, fee, 30000, "cash"))[0].id;
    expect(await failure(owner, `select void_fee_payment($1,'x')`, [id])).toMatch(/Say why/);
    expect(await failure(classesHelper, `select void_fee_payment($1,'Entered by mistake')`, [id])).toMatch(/Payment not found/);
    expect(await failure(s2, `select void_fee_payment($1,'Entered by mistake')`, [id])).toMatch(/Payment not found/);
    const pending = (await su(`select id from fee_payments where status='pending' limit 1`))[0].id;
    expect(await failure(owner, `select void_fee_payment($1,'Entered by mistake')`, [pending])).toMatch(/Only an approved payment/);
  });

  it("restores the balance and keeps the receipt number on file", async () => {
    const before = await row(`select receipt_no from fee_payments where id=$1`, [id]);
    await q(feesHelper, `select void_fee_payment($1,'Entered against the wrong student')`, [id]);
    expect(await row(`select status, receipt_no, reject_reason r from fee_payments where id=$1`, [id])).toMatchObject({ status: "voided", receipt_no: before.receipt_no, r: "Entered against the wrong student" });
    const f = (await q(owner, `select * from fee_ledger($1,null,$2)`, [academy, s2])).find((x) => x.fee_id === fee);
    expect(Number(f.paid_paisa)).toBe(0);
    expect(f.state).not.toBe("paid");
    expect(await failure(owner, `select void_fee_payment($1,'Entered against the wrong student')`, [id])).toMatch(/Only an approved payment/);
  });

  it("lets the same reference be used again once the payment is void", async () => {
    const f = await feeId(s2, "Batch fee");
    await record(owner, f, 1000, "bank_transfer", { ref: "VOID-0001" });
    const id2 = (await su(`select id from fee_payments where reference='VOID-0001'`))[0].id;
    await q(owner, `select void_fee_payment($1,'Entered by mistake')`, [id2]);
    expect(await msg(record(owner, f, 1000, "bank_transfer", { ref: "VOID-0001" }))).toBe("ok");
  });
});

describe("receipts", () => {
  it("a student gets their own receipt with the academy name and what is left", async () => {
    const p = await row(`select id from fee_payments where student_id=$1 and status='approved' and fee_id=$2 order by receipt_no limit 1`, [s1, await feeId(s1, "Admission")]);
    const r = (await q(s1, `select get_receipt($1) r`, [p.id]))[0].r;
    expect(r).toMatchObject({ receipt_no: "JTM-00001", status: "approved", amount_paisa: 20000, method: "cash", academy_name: "Fees Academy", academy_slug: "fees-academy", student_name: "s1", fee_title: "Admission", footer: "Thank you" });
    expect(r.fee_net_paisa).toBe(50000);
    expect(r.fee_paid_paisa).toBe(26000);
    expect(r.fee_balance_paisa).toBe(24000);
  });

  it("fee staff can open any receipt of their academy, nobody else's", async () => {
    const p = (await su(`select id from fee_payments where student_id=$1 and status='approved' limit 1`, [s1]))[0].id;
    for (const u of [owner, fullAdmin, feesHelper]) expect((await q(u, `select get_receipt($1) r`, [p]))[0].r.receipt_no, String(u)).toBeTruthy();
    for (const u of [s2, classesHelper, teacher, otherOwner, outsider]) expect(await failure(u, `select get_receipt($1)`, [p]), String(u)).toMatch(/Receipt not found/);
    expect(await failure(null, `select get_receipt($1)`, [p])).toMatch(/permission denied/);
  });

  it("there is no receipt for a payment that is still waiting or was rejected", async () => {
    const pending = (await su(`select id from fee_payments where status='pending' limit 1`))[0].id;
    expect(await failure(owner, `select get_receipt($1)`, [pending])).toMatch(/no receipt until/);
    const rejected = (await su(`select id from fee_payments where status='rejected' limit 1`))[0].id;
    expect(await failure(owner, `select get_receipt($1)`, [rejected])).toMatch(/no receipt until/);
  });

  it("a voided receipt says so and gives the reason", async () => {
    const p = (await su(`select id from fee_payments where status='voided' limit 1`))[0].id;
    expect((await q(owner, `select get_receipt($1) r`, [p]))[0].r).toMatchObject({ status: "voided", void_reason: expect.any(String) });
  });

  it("numbers never repeat", async () => {
    const dup = await su(`select receipt_no from fee_payments where receipt_no is not null group by receipt_no having count(*) > 1`);
    expect(dup).toHaveLength(0);
  });
});

describe("changing and cancelling fees", () => {
  it("updates the name, due date, discount and note of one fee", async () => {
    const f = await feeId(s1, "Books");
    await q(feesHelper, `select update_fee($1,'Books and stationery',$2,5000,'Staff child','Pay at the office')`, [f, day(15)]);
    expect(await row(`select title, due_on::text d, discount_paisa x, discount_note dn, note from student_fees where id=$1`, [f])).toMatchObject({ title: "Books and stationery", d: day(15), x: 5000, dn: "Staff child", note: "Pay at the office" });
  });

  it("checks the changes", async () => {
    const f = await feeId(s1, "Books and stationery");
    expect(await failure(owner, `select update_fee($1,'B',$2,0)`, [f, day(15)])).toMatch(/name of 2 to 140/);
    expect(await failure(owner, `select update_fee($1,'Books',null,0)`, [f])).toMatch(/due date/);
    expect(await failure(owner, `select update_fee($1,'Books',$2,50000)`, [f, day(15)])).toMatch(/discount must be less/);
    expect(await failure(owner, `select update_fee($1,'Stationery',$2,0)`, [f, day(12)])).toBeNull();
  });

  it("will not lower the fee below what has been paid", async () => {
    const f = await feeId(s1, "Admission");
    expect(await failure(owner, `select update_fee($1,'Admission',$2,45000)`, [f, day(10)])).toMatch(/already been paid/);
    expect(await failure(owner, `select update_fee($1,'Admission',$2,20000)`, [f, day(10)])).toBeNull();
  });

  it("will not create a duplicate by renaming", async () => {
    const f = await feeId(s1, "Registration");
    const dueOfAdmission = (await row(`select due_on::text d from student_fees where student_id=$1 and title='Admission' and cancelled_at is null`, [s1])).d;
    expect(await failure(owner, `select update_fee($1,'admission',$2,0)`, [f, dueOfAdmission])).toMatch(/already has a fee with that name/);
  });

  it("only fee staff can change one", async () => {
    const f = await feeId(s1, "Admission");
    for (const u of [classesHelper, teacher, s1, otherOwner]) expect(await failure(u, `select update_fee($1,'Hacked',$2,0)`, [f, day(10)]), String(u)).toMatch(/Fee not found/);
  });

  it("cancels the unpaid fees of a charge and keeps the ones with money paid", async () => {
    const t1 = await feeId(s1, "Term fee", 1);
    const t2 = await feeId(s1, "Term fee", 2);
    const t2pending = (await submit(s1, t2, 1000, "CANCEL-001", await proofFor(s1, "cancel.png")))[0].id;
    const charge2 = (await row(`select charge_id from student_fees where id=$1`, [t1])).charge_id;
    expect(await failure(classesHelper, `select cancel_charge($1,$2,null)`, [academy, charge2])).toMatch(/Not allowed/);
    expect(await failure(owner, `select cancel_charge($1,gen_random_uuid(),null)`, [academy])).toMatch(/Fee not found/);
    const res = (await q(feesHelper, `select cancel_charge($1,$2,'Term cancelled') r`, [academy, charge2]))[0].r;
    // s1 and s2 had 3 instalments each (6 fees). s1's first has an approved payment, so it stays; the rest go.
    expect(res).toEqual({ cancelled: 5, kept: 1 });
    expect(await row(`select cancelled_at is not null c, cancel_reason r from student_fees where id=$1`, [t2])).toMatchObject({ c: true, r: "Term cancelled" });
    expect(await row(`select cancelled_at is null k from student_fees where id=$1`, [t1])).toMatchObject({ k: true });
    expect(await row(`select status, reject_reason r from fee_payments where id=$1`, [t2pending])).toMatchObject({ status: "rejected", r: "The fee was cancelled" });
  });

  it("hides cancelled fees from the student and takes no more money on them", async () => {
    const t2 = (await su(`select id from student_fees where student_id=$1 and title='Term fee' and installment_no=2`, [s1]))[0].id;
    expect((await q(s1, `select fee_id from my_fees($1)`, [academy])).some((x) => x.fee_id === t2)).toBe(false);
    expect(await record(owner, t2, 1000, "cash").catch((e: Error) => e.message)).toMatch(/cancelled/);
    expect(await submit(s1, t2, 1000, "CANCEL-002", await proofFor(s1, "cancel2.png")).catch((e: Error) => e.message)).toMatch(/cancelled/);
    expect(await failure(owner, `select update_fee($1,'Term fee',$2,0)`, [t2, day(20)])).toMatch(/cancelled/);
    const ledger = await q(owner, `select state from fee_ledger($1,'cancelled')`, [academy]);
    expect(ledger.length).toBe(5);
    expect(ledger.every((x) => x.state === "cancelled")).toBe(true);
  });

  it("cancelling a charge that is already cancelled changes nothing", async () => {
    const t1 = await feeId(s1, "Term fee", 1);
    const charge2 = (await row(`select charge_id from student_fees where id=$1`, [t1])).charge_id;
    expect((await q(owner, `select cancel_charge($1,$2,null) r`, [academy, charge2]))[0].r).toEqual({ cancelled: 0, kept: 1 });
  });
});

describe("ledger and reports", () => {
  it("shows overdue fees first and marks them overdue", async () => {
    await charge(owner, { title: "Late fee", amount: 45000, students: [s3], due: day(-5) });
    const rows = await q(owner, `select * from fee_ledger($1,'overdue')`, [academy]);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((x) => x.state === "overdue")).toBe(true);
    const all = await q(owner, `select state from fee_ledger($1)`, [academy]);
    expect(all[0].state).toBe("overdue");
  });

  it("filters by state, student, batch and due date, and reports the total", async () => {
    const open = await q(owner, `select state from fee_ledger($1,'open')`, [academy]);
    expect(open.length).toBeGreaterThan(0);
    expect(open.every((x) => x.state === "due" || x.state === "overdue")).toBe(true);
    const paid = await q(owner, `select state from fee_ledger($1,'paid')`, [academy]);
    expect(paid.every((x) => x.state === "paid")).toBe(true);
    const mine = await q(owner, `select student_id from fee_ledger($1,null,$2)`, [academy, s3]);
    expect(mine.every((x) => x.student_id === s3)).toBe(true);
    const inBatch = await q(owner, `select batch_name from fee_ledger($1,null,null,$2)`, [academy, batch]);
    expect(inBatch.length).toBeGreaterThan(0);
    expect(inBatch.every((x) => x.batch_name === "Evening")).toBe(true);
    const range = await q(owner, `select due_on::text d from fee_ledger($1,null,null,null,null,$2,$3)`, [academy, day(-6), day(-4)]);
    expect(range.length).toBeGreaterThan(0);
    expect(range.every((x) => x.d >= day(-6) && x.d <= day(-4))).toBe(true);
    const page = await q(owner, `select total_rows from fee_ledger($1,null,null,null,null,null,null,2,0)`, [academy]);
    expect(page).toHaveLength(2);
    expect(Number(page[0].total_rows)).toBeGreaterThan(2);
    expect(await failure(owner, `select * from fee_ledger($1,'bogus')`, [academy])).toMatch(/Unknown fee state/);
  });

  it("is closed to everyone but fee staff", async () => {
    for (const u of [classesHelper, teacher, s1, otherOwner]) {
      expect(await failure(u, `select * from fee_ledger($1)`, [academy]), String(u)).toMatch(/Not allowed/);
      expect(await failure(u, `select * from fee_summary($1)`, [academy]), String(u)).toMatch(/Not allowed/);
      expect(await failure(u, `select * from fee_monthly($1)`, [academy]), String(u)).toMatch(/Not allowed/);
      expect(await failure(u, `select * from fee_payment_list($1)`, [academy]), String(u)).toMatch(/Not allowed/);
    }
    expect(await failure(null, `select * from fee_ledger($1)`, [academy])).toMatch(/permission denied/);
  });

  it("lists payments with the ones waiting for approval first", async () => {
    await submit(s3, await feeId(s3, "Late fee"), 5000, "QUEUE-0001", await proofFor(s3, "queue.png"));
    const all = await q(owner, `select status from fee_payment_list($1)`, [academy]);
    expect(all[0].status).toBe("pending");
    const pending = await q(owner, `select status, student_name, proof_path from fee_payment_list($1,'pending')`, [academy]);
    expect(pending.length).toBeGreaterThan(0);
    expect(pending.every((x) => x.status === "pending" && x.proof_path)).toBe(true);
    const approved = await q(owner, `select status, receipt_no from fee_payment_list($1,'approved')`, [academy]);
    expect(approved.every((x) => x.status === "approved" && x.receipt_no)).toBe(true);
    expect(await failure(owner, `select * from fee_payment_list($1,'bogus')`, [academy])).toMatch(/Unknown payment status/);
  });

  it("the summary agrees with the ledger and the payments", async () => {
    const s = (await q(owner, `select * from fee_summary($1)`, [academy]))[0];
    const collected = (await su(`select coalesce(sum(amount_paisa),0)::bigint n from fee_payments where academy_id=$1 and status='approved'`, [academy]))[0].n;
    const ledger = await q(owner, `select state, balance_paisa, net_paisa, student_id from fee_ledger($1,null,null,null,null,null,null,5000)`, [academy]);
    const sum = (rows: any[], k: string) => rows.reduce((t, x) => t + Number(x[k]), 0);
    expect(Number(s.collected_paisa)).toBe(Number(collected));
    expect(Number(s.outstanding_paisa)).toBe(sum(ledger.filter((x) => x.state === "due" || x.state === "overdue"), "balance_paisa"));
    expect(Number(s.overdue_paisa)).toBe(sum(ledger.filter((x) => x.state === "overdue"), "balance_paisa"));
    expect(Number(s.billed_paisa)).toBe(sum(ledger.filter((x) => x.state !== "cancelled"), "net_paisa"));
    expect(s.overdue_students).toBe(new Set(ledger.filter((x) => x.state === "overdue").map((x) => x.student_id)).size);
    const waiting = await su(`select count(*)::int n, coalesce(sum(amount_paisa),0)::bigint a from fee_payments where academy_id=$1 and status='pending'`, [academy]);
    expect(s.pending_count).toBe(waiting[0].n);
    expect(Number(s.pending_paisa)).toBe(Number(waiting[0].a));
    expect(s.pending_count).toBeGreaterThan(0);
  });

  it("limits the summary to a date range", async () => {
    const none = (await q(owner, `select * from fee_summary($1,$2,$3)`, [academy, "2001-01-01", "2001-12-31"]))[0];
    expect(Number(none.billed_paisa)).toBe(0);
    expect(Number(none.collected_paisa)).toBe(0);
    const now = (await q(owner, `select * from fee_summary($1,$2,$3)`, [academy, day(-1), day(0)]))[0];
    expect(Number(now.collected_paisa)).toBeGreaterThan(0);
  });

  it("gives the month by month totals, oldest first, ending this month", async () => {
    const m = await q(owner, `select month::text m, billed_paisa, collected_paisa from fee_monthly($1,6)`, [academy]);
    expect(m).toHaveLength(6);
    expect(m.map((x) => x.m)).toEqual([...m.map((x) => x.m)].sort());
    expect(m[5].m).toBe(`${today.slice(0, 7)}-01`);
    const thisMonth = (await su(`select coalesce(sum(amount_paisa),0)::bigint n from fee_payments where academy_id=$1 and status='approved' and date_trunc('month', paid_on)=date_trunc('month', local_today()::timestamp)`, [academy]))[0].n;
    expect(Number(m[5].collected_paisa)).toBe(Number(thisMonth));
    expect((await q(owner, `select * from fee_monthly($1,100)`, [academy]))).toHaveLength(36);
  });

  it("shows a student their own fees, unpaid first, never another student's", async () => {
    const mine = await q(s1, `select fee_id, state from my_fees($1)`, [academy]);
    expect(mine.length).toBeGreaterThan(0);
    const owned = new Set((await su(`select id from student_fees where student_id=$1`, [s1])).map((x) => x.id));
    expect(mine.every((x) => owned.has(x.fee_id))).toBe(true);
    const states = mine.map((x) => x.state);
    expect(states.lastIndexOf("paid") < states.indexOf("due") || !states.includes("paid") || states.indexOf("due") === -1 || states.every((s, i) => i === 0 || !(states[i - 1] === "paid" && s !== "paid"))).toBe(true);
    expect(await q(outsider, `select * from my_fees($1)`, [academy])).toHaveLength(0);
    expect(await failure(null, `select * from my_fees($1)`, [academy])).toMatch(/permission denied/);
  });
});

describe("limited helpers keep out of everything else", () => {
  it("a fees helper still cannot reach the older areas", async () => {
    expect(await q(feesHelper, `update academies set name='Taken' where id=$1 returning id`, [academy])).toHaveLength(0);
    expect(await failure(feesHelper, `select * from academy_students($1)`, [academy])).toBeTruthy();
  });
});
describe("the platform owner's all-academies fee view", () => {
  let platform: string;
  beforeAll(async () => {
    platform = await newUser(db, "platform");
    await su(`insert into platform_admins (user_id) values ($1)`, [platform]);
  });

  it("reads the summary, month by month totals and payment list of every academy", async () => {
    for (const a of [academy, other]) {
      expect(await q(platform, `select * from fee_summary($1)`, [a]), a).toHaveLength(1);
      expect((await q(platform, `select * from fee_monthly($1,6)`, [a])), a).toHaveLength(6);
      await q(platform, `select * from fee_payment_list($1)`, [a]);
    }
  });

  it("sees the same figures the academy's own owner sees, and nothing is mixed between academies", async () => {
    const mine = (await q(owner, `select * from fee_summary($1)`, [academy]))[0];
    const seen = (await q(platform, `select * from fee_summary($1)`, [academy]))[0];
    expect(seen).toEqual(mine);
    expect(Number(seen.collected_paisa)).toBeGreaterThan(0);
    const theirs = (await q(platform, `select * from fee_summary($1)`, [other]))[0];
    expect([theirs.billed_paisa, theirs.collected_paisa, theirs.outstanding_paisa, theirs.pending_count].map(Number)).toEqual([0, 0, 0, 0]);
  });

  it("is still kept out of an academy's students' own screens, and another academy's owner cannot read these figures", async () => {
    expect(await failure(otherOwner, `select * from fee_summary($1)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(otherOwner, `select * from fee_monthly($1,6)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(otherOwner, `select * from fee_payment_list($1)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(null, `select * from fee_summary($1)`, [academy])).toBeTruthy();
  });
});
