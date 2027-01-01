import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Every student record gets a roll number the moment it is created, by whichever route: the academy adding them, the spreadsheet
// import, a waiting-list sign-in, the student joining on their own. The number is a running serial per academy, never reused,
// never changed afterwards, and a trial-class enquiry (which is not a student record) never has one.

let db: Db;
let owner: string, otherOwner: string, helper: string;
let academy: string, second: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const account = async (email: string) => (await su(`insert into auth.users (email, raw_user_meta_data) values ($1,'{}'::jsonb) returning id`, [email]))[0].id as string;
const importRows = (who: string | null, rows: unknown[], acad = academy) =>
  q(who, `select import_students($1,$2::jsonb,null,null) r`, [acad, JSON.stringify(rows)]).then((x) => x[0].r as { joined: number; waiting: number; skipped: number });
const rollOf = async (user: string, acad = academy) =>
  (await su(`select roll_no, roll_code from memberships where academy_id=$1 and user_id=$2 and role='student'`, [acad, user]))[0] as { roll_no: number | null; roll_code: string | null } | undefined;
const add = async (email: string, acad = academy) => {
  const id = await account(email);
  await importRows(acad === academy ? owner : otherOwner, [{ name: "Some Student", email, phone: "" }], acad);
  return id;
};

beforeAll(async () => {
  db = await createDb();
  [owner, otherOwner, helper] = await Promise.all(["owner", "otherOwner", "helper"].map((n) => newUser(db, n)));
  academy = (await q(owner, `select register_academy('Al Hikma Quran Academy','roll-academy') r`))[0].r;
  second = (await q(otherOwner, `select register_academy('Noor','noor-academy') r`))[0].r;
  await db.exec(`update academies set status='active'`);
  await db.query(`insert into memberships (academy_id,user_id,role,scopes) values ($1,$2,'academy_admin',array['students'])`, [academy, helper]);
});

describe("the academy code", () => {
  const prefix = async (name: string) => (await su(`select roll_prefix($1) p`, [name]))[0].p as string;

  it("is the first letter of each word", async () => {
    expect(await prefix("Al Hikma Quran Academy")).toBe("AHQA");
    expect(await prefix("al-hikma quran")).toBe("AHQ");
  });

  it("is at most five letters", async () => {
    expect(await prefix("A B C D E F G")).toBe("ABCDE");
  });

  it("falls back to the first letters of a single word, and to STU when there are no Latin letters", async () => {
    expect(await prefix("Noor")).toBe("NOO");
    expect(await prefix("X")).toBe("STU");
    expect(await prefix("اکیڈمی")).toBe("STU");
    expect(await prefix("")).toBe("STU");
  });
});

describe("giving out numbers", () => {
  it("numbers students 1, 2, 3 in the order they are added, with the academy's code", async () => {
    const a = await add("first@example.test"), b = await add("second@example.test"), c = await add("third@example.test");
    expect(await rollOf(a)).toEqual({ roll_no: 1, roll_code: "AHQA-0001" });
    expect(await rollOf(b)).toEqual({ roll_no: 2, roll_code: "AHQA-0002" });
    expect(await rollOf(c)).toEqual({ roll_no: 3, roll_code: "AHQA-0003" });
  });

  it("keeps a separate count for each academy", async () => {
    const id = await add("elsewhere@example.test", second);
    expect(await rollOf(id, second)).toEqual({ roll_no: 1, roll_code: "NOO-0001" });
  });

  it("does not use up a number when the same person is added again", async () => {
    const id = await add("again@example.test");
    const before = await rollOf(id);
    await importRows(owner, [{ name: "Again", email: "again@example.test", phone: "+92 300 1234567" }]);
    await importRows(owner, [{ name: "Again", email: "again@example.test", phone: "" }]);
    expect(await rollOf(id)).toEqual(before);
    const next = await add("after-again@example.test");
    expect((await rollOf(next))!.roll_no).toBe(before!.roll_no! + 1);
  });

  it("gives a student who joins on their own a number too", async () => {
    const id = await account("self@example.test");
    await su(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student','active')`, [academy, id]);
    expect((await rollOf(id))!.roll_no).toBeGreaterThan(0);
  });

  it("gives someone on the waiting list their number at their first sign-in, not before", async () => {
    expect(await importRows(owner, [{ name: "Late", email: "late@example.test", phone: "" }])).toMatchObject({ waiting: 1, joined: 0 });
    const before = (await su(`select coalesce(max(roll_no),0) m from memberships where academy_id=$1`, [academy]))[0].m as number;
    const id = await account("late@example.test");
    expect((await q(id, `select claim_student_preregistrations() n`))[0].n).toBe(1);
    expect((await rollOf(id))!.roll_no).toBe(before + 1);
  });

  it("leaves staff without a number", async () => {
    const rows = await su(`select roll_no, roll_code from memberships where academy_id=$1 and role <> 'student'`, [academy]);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r).toEqual({ roll_no: null, roll_code: null });
  });

  it("writes five-digit numbers in full instead of cutting them", async () => {
    await su(`update academy_roll_counters set next_no = 12344 where academy_id=$1`, [academy]);
    const id = await add("big@example.test");
    expect(await rollOf(id)).toEqual({ roll_no: 12344, roll_code: "AHQA-12344" });
  });
});

describe("a number, once given, stays", () => {
  let id: string, given: { roll_no: number | null; roll_code: string | null };
  beforeAll(async () => { id = await add("stays@example.test"); given = (await rollOf(id))!; });

  it("cannot be changed by the owner or a helper editing the row", async () => {
    await failure(owner, `update memberships set roll_no = 999, roll_code = 'HACK-0999' where academy_id=$1 and user_id=$2 and role='student'`, [academy, id]);
    expect(await rollOf(id)).toEqual(given);
    await failure(helper, `update memberships set roll_no = 998, phone = '+92 300 0000000' where academy_id=$1 and user_id=$2 and role='student'`, [academy, id]);
    expect(await rollOf(id)).toEqual(given);
    await su(`update memberships set roll_no = 997, roll_code = 'HACK-0997' where academy_id=$1 and user_id=$2 and role='student'`, [academy, id]);
    expect(await rollOf(id)).toEqual(given);
  });

  it("cannot be cleared", async () => {
    await su(`update memberships set roll_no = null, roll_code = null where academy_id=$1 and user_id=$2 and role='student'`, [academy, id]);
    expect(await rollOf(id)).toEqual(given);
  });

  it("is kept when the student leaves, and is not given to the next student", async () => {
    await su(`update memberships set status='removed' where academy_id=$1 and user_id=$2 and role='student'`, [academy, id]);
    expect(await rollOf(id)).toEqual(given);
    const next = await add("next-after-leaver@example.test");
    expect((await rollOf(next))!.roll_no).toBeGreaterThan(given.roll_no!);
  });

  it("is unique inside an academy", async () => {
    const taken = (await su(`select roll_no from memberships where academy_id=$1 and roll_no is not null`, [academy])).map((r) => r.roll_no);
    expect(new Set(taken).size).toBe(taken.length);
  });
});

describe("no number for a trial-class enquiry", () => {
  it("has no student record, so nothing is numbered", async () => {
    const before = (await su(`select count(*)::int n from memberships where academy_id=$1 and roll_no is not null`, [academy]))[0].n;
    await account("trial-child@example.test");
    const after = (await su(`select count(*)::int n from memberships where academy_id=$1 and roll_no is not null`, [academy]))[0].n;
    expect(after).toBe(before);
  });
});

describe("the counter table", () => {
  it("cannot be read or written by a signed-in user", async () => {
    expect(await failure(owner, `select * from academy_roll_counters`)).not.toBeNull();
    expect(await failure(owner, `update academy_roll_counters set next_no = 1`)).not.toBeNull();
  });

  it("is not something a client can call", async () => {
    expect(await failure(owner, `select * from next_roll_number($1)`, [academy])).not.toBeNull();
  });
});

describe("the Students list", () => {
  it("shows each student's number", async () => {
    const id = await add("listed@example.test");
    const given = (await rollOf(id))!;
    const row = (await q(owner, `select roll_code from academy_students($1) where user_id=$2`, [academy, id]))[0];
    expect(row.roll_code).toBe(given.roll_code);
  });

  it("is still for the students permission only", async () => {
    expect(await failure(helper, `select * from academy_students($1)`, [academy])).toBeNull();
    expect(await failure(await newUser(db, "stranger"), `select * from academy_students($1)`, [academy])).toMatch(/Not allowed/);
  });
});

describe("a student reads their own number", () => {
  it("can see it on their own record, and not anyone else's", async () => {
    const a = await add("mine@example.test"), b = await add("theirs@example.test");
    const mine = await q(a, `select user_id, roll_code from memberships where role='student' and academy_id=$1`, [academy]);
    expect(mine.map((r) => r.user_id)).toEqual([a]);
    expect(mine[0].roll_code).toBe((await rollOf(a))!.roll_code);
    expect(mine.find((r) => r.user_id === b)).toBeUndefined();
  });
});

describe("students who were already here when this migration is run", () => {
  it("are numbered oldest first, and running it again changes nothing", async () => {
    const owner2 = await newUser(db, "owner2");
    const old = (await q(owner2, `select register_academy('Bright Minds Institute','bright-minds') r`))[0].r as string;
    await db.exec(`update academies set status='active'`);
    const [oldest, middle, newest] = await Promise.all(["old-a@example.test", "old-b@example.test", "old-c@example.test"].map(account));
    // the state before the migration: students with no number and no counter
    await db.exec(`alter table memberships disable trigger memberships_roll`);
    await su(
      `insert into memberships (academy_id,user_id,role,status,created_at) values
         ($1,$4,'student','active','2026-03-01'), ($1,$2,'student','active','2026-01-01'), ($1,$3,'student','removed','2026-02-01')`,
      [old, oldest, middle, newest],
    );
    await db.exec(`alter table memberships enable trigger memberships_roll`);
    expect((await su(`select count(*)::int n from memberships where academy_id=$1 and roll_no is not null`, [old]))[0].n).toBe(0);

    const sql = readFileSync(path.resolve(__dirname, "../../supabase/migrations/20261231000071_student_roll_numbers.sql"), "utf8");
    await db.exec(sql);
    const numbered = async () => (await su(`select user_id, roll_code from memberships where academy_id=$1 and role='student' order by roll_no`, [old])) as { user_id: string; roll_code: string }[];
    const first = await numbered();
    expect(first.map((r) => r.user_id)).toEqual([oldest, middle, newest]);         // January, February (removed), March
    expect(first.map((r) => r.roll_code)).toEqual(["BMI-0001", "BMI-0002", "BMI-0003"]);

    await db.exec(sql);                                                            // safe to run twice
    expect(await numbered()).toEqual(first);
    const late = await account("old-late@example.test");
    await importRows(owner2, [{ name: "Late", email: "old-late@example.test", phone: "" }], old);
    expect((await rollOf(late, old))!.roll_code).toBe("BMI-0004");
  });
});

describe("roll numbers on a batch's roster", () => {
  let teacher: string, otherTeacher: string, inside: string, outside: string, batch: string;

  beforeAll(async () => {
    [teacher, otherTeacher] = await Promise.all(["Ustadh One", "Ustadh Two"].map((n) => newUser(db, n)));
    await su(`insert into memberships (academy_id,user_id,role) values ($1,$2,'instructor'), ($1,$3,'instructor')`, [academy, teacher, otherTeacher]);
    inside = await add("roster-in@example.test");
    outside = await add("roster-out@example.test");
    batch = (await su(`insert into academy_batches (academy_id,name,teacher_id,created_by) values ($1,'Evening Batch',$2,$3) returning id`, [academy, teacher, owner]))[0].id;
    await su(`insert into batch_students (batch_id,student_id,academy_id) values ($1,$2,$3)`, [batch, inside, academy]);
  });

  const codes = (who: string | null) => q(who, `select student_id, roll_code from batch_roll_codes($1)`, [batch]);

  it("gives the batch's teacher the roll numbers of the students in that batch only", async () => {
    const rows = await codes(teacher);
    expect(rows).toHaveLength(1);
    expect(rows[0].student_id).toBe(inside);
    expect(rows[0].roll_code).toBe((await rollOf(inside))!.roll_code);
    expect(rows.some((r) => r.student_id === outside)).toBe(false);
  });

  it("gives the owner and an administrator who runs classes the same list", async () => {
    expect(await codes(owner)).toHaveLength(1);
    const classesAdmin = await newUser(db, "classesAdmin");
    await su(`insert into memberships (academy_id,user_id,role,scopes) values ($1,$2,'academy_admin',array['classes'])`, [academy, classesAdmin]);
    expect(await codes(classesAdmin)).toHaveLength(1);
  });

  it("refuses another teacher, a fees or students helper, a student and a visitor", async () => {
    for (const u of [otherTeacher, helper, inside]) expect(await failure(u, `select * from batch_roll_codes($1)`, [batch]), String(u)).toMatch(/Batch not found/);
    expect(await failure(null, `select * from batch_roll_codes($1)`, [batch])).toMatch(/permission denied/);
  });

  it("follows the batch: a student taken out of it is not listed, and is listed again when put back", async () => {
    await su(`delete from batch_students where batch_id=$1 and student_id=$2`, [batch, inside]);
    expect(await codes(teacher)).toHaveLength(0);
    await su(`insert into batch_students (batch_id,student_id,academy_id) values ($1,$2,$3)`, [batch, inside, academy]);
    expect(await codes(teacher)).toHaveLength(1);
  });
});
