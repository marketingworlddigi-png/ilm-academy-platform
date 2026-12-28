import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, denied, newUser, type Db } from "./harness";

// Migration 24: gender, country and study stage are copied onto the profile at sign-up, so the platform admin can see
// who has registered. Bad values become NULL instead of breaking registration.

let db: Db;
let admin: string, other: string;

async function signUp(meta: Record<string, unknown>) {
  const r = await db.query<{ id: string }>(`insert into auth.users (raw_user_meta_data) values ($1::jsonb) returning id`, [JSON.stringify(meta)]);
  return r.rows[0].id;
}
const profile = async (id: string) =>
  (await db.query<{ gender: string | null; country: string | null; study_level: string | null; full_name: string | null }>(
    `select gender, country, study_level, full_name from public.profiles where id = $1`, [id])).rows[0];

beforeAll(async () => {
  db = await createDb();
  admin = await newUser(db, "admin");
  other = await newUser(db, "other");
  await db.query(`insert into platform_admins (user_id) values ($1)`, [admin]);
});

describe("sign-up copies the registration details onto the profile", () => {
  it("stores gender, country and study stage", async () => {
    const id = await signUp({ full_name: "Amina Khan", gender: "female", country: "PK", study_level: "II" });
    expect(await profile(id)).toEqual({ full_name: "Amina Khan", gender: "female", country: "PK", study_level: "II" });
  });

  it("accepts male and every study stage value the form offers", async () => {
    for (const level of ["new", "I", "II", "III", "IV", "unsure"]) {
      const id = await signUp({ full_name: "Student", gender: "male", country: "GB", study_level: level });
      expect(await profile(id)).toMatchObject({ gender: "male", study_level: level });
    }
  });

  it("leaves the fields empty when they were not given (an account made before this migration)", async () => {
    const id = await signUp({ full_name: "Old Account" });
    expect(await profile(id)).toEqual({ full_name: "Old Account", gender: null, country: null, study_level: null });
  });

  it("turns an unexpected value into NULL instead of rejecting the sign-up", async () => {
    const id = await signUp({ full_name: "Odd", gender: "other", country: "Pakistan", study_level: "V" });
    expect(await profile(id)).toEqual({ full_name: "Odd", gender: null, country: null, study_level: null });
  });

  it("survives completely empty metadata", async () => {
    const r = await db.query<{ id: string }>(`insert into auth.users (raw_user_meta_data) values (null) returning id`);
    expect(await profile(r.rows[0].id)).toEqual({ full_name: null, gender: null, country: null, study_level: null });
  });
});

describe("who can read and change it", () => {
  it("the platform admin can read gender for every account", async () => {
    const female = await signUp({ full_name: "F", gender: "female" });
    const male = await signUp({ full_name: "M", gender: "male" });
    const rows = await as(db, admin, async () => (await db.query<{ id: string; gender: string }>(`select id, gender from profiles where gender is not null`)).rows);
    const byId = new Map(rows.map((r) => [r.id, r.gender]));
    expect(byId.get(female)).toBe("female");
    expect(byId.get(male)).toBe("male");
  });

  it("an ordinary student sees only their own row", async () => {
    const rows = await as(db, other, async () => (await db.query<{ id: string }>(`select id from profiles`)).rows);
    expect(rows.map((r) => r.id)).toEqual([other]);
  });

  it("a student can add their own gender, but not set a value the table does not allow", async () => {
    await as(db, other, async () => { await db.exec(`update profiles set gender = 'male' where id = '${other}'`); });
    expect((await profile(other)).gender).toBe("male");
    expect(await denied(db, other, `update profiles set gender = 'robot' where id = '${other}'`)).toBe(true);
  });

  it("a student cannot change someone else's profile", async () => {
    const victim = await signUp({ full_name: "Victim", gender: "female" });
    await as(db, other, async () => { await db.exec(`update profiles set gender = 'male' where id = '${victim}'`); });
    expect((await profile(victim)).gender).toBe("female");
  });
});
