import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 26: the WhatsApp check and the guided application. Runs the real migrations in PGlite as the signed-in user.

let db: Db;
let admin: string, owner: string, student: string, other: string;
let academy: string, course: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const root = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];

const hash = (n: string) => n.repeat(64).slice(0, 64); // any 64 hex characters stands in for the server's keyed hash
const PHONE = "+923001234567";

beforeAll(async () => {
  db = await createDb();
  [admin, owner, student, other] = await Promise.all(["admin", "owner", "student", "other"].map((n) => newUser(db, n)));
  await db.query(`insert into platform_admins (user_id) values ($1)`, [admin]);
  academy = (await q(owner, `select register_academy('Noor Academy','noor-academy') id`))[0].id;
  await q(admin, `select review_academy($1,'active',null)`, [academy]);
  course = (await q(owner, `insert into courses (academy_id,slug,title,created_by,enrollment_mode) values ($1,'alim','Alim course',$2,'admission') returning id`, [academy, owner]))[0].id;
  const m = (await root(`insert into course_modules (course_id,title,position) values ($1,'Unit 1',1) returning id`, [course]))[0].id;
  await root(`insert into lessons (course_id,module_id,title,position,is_preview) values ($1,$2,'Lesson 1',1,true)`, [course, m]);
  await root(`update courses set status='published' where id=$1`, [course]);
});

describe("checking a WhatsApp number", () => {
  it("needs a signed-in person, a real international number and a well-formed hash", async () => {
    expect(await failure(null, `select start_phone_verification($1,$2)`, [PHONE, hash("a")])).toMatch(/permission denied|Sign in/);
    expect(await failure(student, `select start_phone_verification('0300 1234567',$1)`, [hash("a")])).toMatch(/country code/);
    expect(await failure(student, `select start_phone_verification($1,'abc')`, [PHONE])).toMatch(/Could not prepare/);
  });

  it("a wrong code is counted and refused, the right one verifies, and a code works once", async () => {
    await q(student, `select start_phone_verification($1,$2)`, [PHONE, hash("a")]);
    expect((await q(student, `select check_phone_verification($1,$2) ok`, [PHONE, hash("b")]))[0].ok).toBe(false);
    expect((await q(student, `select check_phone_verification($1,$2) ok`, [PHONE, hash("a")]))[0].ok).toBe(true);
    expect(await q(student, `select phone from verified_phones`)).toEqual([{ phone: PHONE }]);
    expect(await failure(student, `select check_phone_verification($1,$2)`, [PHONE, hash("a")])).toMatch(/expired/);
  });

  it("asking again straight away is refused, and nobody can see or write another person's records", async () => {
    expect(await failure(student, `select start_phone_verification($1,$2)`, [PHONE, hash("c")])).toMatch(/Wait a minute/);
    expect(await q(other, `select 1 from verified_phones`)).toHaveLength(0);
    expect(await failure(other, `insert into verified_phones (user_id, phone) values ($1,$2)`, [other, PHONE])).toMatch(/permission denied/);
    expect(await failure(student, `select 1 from phone_verifications`)).toMatch(/permission denied/);
  });

  it("five wrong tries lock the code; five codes an hour is the limit; an expired code is refused", async () => {
    await root(`update phone_verifications set created_at = now() - interval '2 minutes'`);
    await q(other, `select start_phone_verification($1,$2)`, [PHONE, hash("d")]);
    for (let i = 0; i < 5; i++) expect((await q(other, `select check_phone_verification($1,$2) ok`, [PHONE, hash("e")]))[0].ok).toBe(false);
    expect(await failure(other, `select check_phone_verification($1,$2)`, [PHONE, hash("d")])).toMatch(/Too many wrong tries/);
    await root(`update phone_verifications set created_at = now() - interval '2 minutes' where user_id = $1`, [other]);
    expect(await failure(other, `select start_phone_verification($1,$2)`, [PHONE, hash("f")])).toBeNull();
    await root(`update phone_verifications set expires_at = now() - interval '1 second' where user_id = $1`, [other]);
    expect(await failure(other, `select check_phone_verification($1,$2)`, [PHONE, hash("f")])).toMatch(/expired/);
    for (let i = 0; i < 3; i++) {
      await root(`update phone_verifications set created_at = now() - interval '2 minutes' where user_id = $1`, [other]);
      await q(other, `select start_phone_verification($1,$2)`, [PHONE, hash("1")]);
    }
    await root(`update phone_verifications set created_at = now() - interval '2 minutes' where user_id = $1`, [other]);
    expect(await failure(other, `select start_phone_verification($1,$2)`, [PHONE, hash("2")])).toMatch(/Too many codes/);
  });
});

describe("the guided application", () => {
  const details = {
    father_name: "Abdul Rehman", gender: "male", date_of_birth: "2008-03-14", country: "PK", city: "Karachi",
    language: "urdu", class_days: ["Monday", "wednesday", "monday"], preferred_time: "17:30", profession: "Student", fee_choice: "group_class",
  };

  it("keeps the cleaned answers, marks a verified WhatsApp number and leaves other numbers unverified", async () => {
    const id = (await q(student, `select submit_admission($1,$2,'Ali Khan',$3,'Please call after Asr',$4::jsonb) id`, [academy, course, PHONE, JSON.stringify({ ...details, unknown_key: "dropped" })]))[0].id;
    const row = (await root(`select details, whatsapp_verified from admissions where id=$1`, [id]))[0];
    expect(row.whatsapp_verified).toBe(true);
    expect(row.details).toEqual({ ...details, class_days: ["monday", "wednesday"] });
    const other1 = (await q(other, `select submit_admission($1,null,'Sara Noor','0300 7654321') id`, [academy]))[0].id;
    expect((await root(`select whatsapp_verified, details from admissions where id=$1`, [other1]))[0]).toEqual({ whatsapp_verified: false, details: {} });
  });

  it("the academy's owner can read the answers", async () => {
    const rows = await q(owner, `select details ->> 'father_name' f, whatsapp_verified from admissions where course_id=$1`, [course]);
    expect(rows).toEqual([{ f: "Abdul Rehman", whatsapp_verified: true }]);
  });

  it.each([
    [{ gender: "x" }, /male or female/],
    [{ date_of_birth: "2999-01-01" }, /real date/],
    [{ date_of_birth: "14/03/2008" }, /day, month and year/],
    [{ country: "pakistan" }, /country/],
    [{ language: "klingon" }, /teaching language/],
    [{ class_days: ["funday"] }, /class days/],
    [{ preferred_time: "25:00" }, /class time/],
    [{ fee_choice: "free" }, /fee options/],
    [{ city: "x".repeat(81) }, /city/],
  ])("refuses a bad answer %j", async (bad, message) => {
    const stranger = await newUser(db, `applicant ${JSON.stringify(bad)}`);
    expect(await failure(stranger, `select submit_admission($1,$2,'Ali Khan','0300 1234567',null,$3::jsonb)`, [academy, course, JSON.stringify(bad)])).toMatch(message);
  });
});
