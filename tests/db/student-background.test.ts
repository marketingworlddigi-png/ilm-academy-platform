import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, denied, newUser, type Db } from "./harness";
import {
  AGE_GROUPS, AVAILABILITY, EDUCATION_LEVELS, INTEREST_OPTIONS, ISLAMIC_EDUCATION, OCCUPATIONS, STUDENT_COLUMNS, STUDENT_REFERRALS,
  STUDY_GOALS, STUDY_LANGUAGE_OPTIONS, STUDY_MODE_OPTIONS,
} from "../../src/lib/auth/student-profile";

// Migration 29: the optional "Your background" answers are copied onto the profile at sign-up. Bad values become NULL instead of
// breaking registration, and only the student and the platform admin can read them.

let db: Db;
let admin: string, student: string, other: string;

const MIGRATION = readFileSync(path.resolve(__dirname, "../../supabase/migrations/20261117000029_student_background.sql"), "utf8");
const COLUMNS = STUDENT_COLUMNS.split(", ");

type Row = Record<string, string | string[] | null>;
async function signUp(meta: Record<string, unknown>) {
  const r = await db.query<{ id: string }>(`insert into auth.users (raw_user_meta_data) values ($1::jsonb) returning id`, [JSON.stringify(meta)]);
  return r.rows[0].id;
}
const profile = async (id: string): Promise<Row> =>
  (await db.query<Row>(`select ${STUDENT_COLUMNS} from public.profiles where id = $1`, [id])).rows[0];
const NOTHING: Row = Object.fromEntries(COLUMNS.map((c) => [c, null]));

beforeAll(async () => {
  db = await createDb();
  admin = await newUser(db, "admin");
  student = await newUser(db, "student");
  other = await newUser(db, "other");
  await db.query(`insert into platform_admins (user_id) values ($1)`, [admin]);
});

describe("sign-up copies the background answers onto the profile", () => {
  it("stores every answer that was given", async () => {
    const answers = {
      education_level: "bachelors", occupation: "employed", islamic_education: "darse_partial", study_goal: "complete_darse",
      interests: ["quran", "fiqh"], study_modes: ["live_online", "recorded"], study_languages: ["ur", "en"], availability: ["evening", "weekends"],
      age_group: "25_34", city: "Lahore", referral_source: "friend",
    };
    const id = await signUp({ full_name: "Amina Khan", ...answers });
    expect(await profile(id)).toEqual(answers);
  });

  it("leaves everything empty when nothing was given (a form left closed, or an older account)", async () => {
    expect(await profile(await signUp({ full_name: "Closed Form" }))).toEqual(NOTHING);
  });

  it("accepts every code the form offers, so the lists in the app and in the database cannot drift apart", async () => {
    const single: Array<[string, readonly (readonly [string, string])[]]> = [
      ["education_level", EDUCATION_LEVELS], ["occupation", OCCUPATIONS], ["islamic_education", ISLAMIC_EDUCATION],
      ["study_goal", STUDY_GOALS], ["age_group", AGE_GROUPS], ["referral_source", STUDENT_REFERRALS],
    ];
    for (const [column, list] of single) {
      for (const [code] of list) {
        const id = await signUp({ full_name: "Each", [column]: code });
        expect(await profile(id), `${column} = ${code}`).toMatchObject({ [column]: code });
      }
    }
    const many: Array<[string, readonly (readonly [string, string])[]]> = [
      ["interests", INTEREST_OPTIONS], ["study_modes", STUDY_MODE_OPTIONS], ["study_languages", STUDY_LANGUAGE_OPTIONS], ["availability", AVAILABILITY],
    ];
    for (const [column, list] of many) {
      const all = list.map((o) => o[0]);
      expect((await profile(await signUp({ full_name: "All", [column]: all })))[column], `${column} (all)`).toEqual(all);
    }
  });

  it("turns an unexpected value into NULL instead of rejecting the sign-up", async () => {
    const id = await signUp({
      full_name: "Odd", education_level: "phd", occupation: "astronaut", islamic_education: 7, study_goal: "", age_group: "ancient",
      referral_source: "carrier pigeon", city: "X", interests: "quran", study_modes: { a: 1 }, availability: ["midnight"], study_languages: [],
    });
    expect(await profile(id)).toEqual(NOTHING);
  });

  it("still creates the account when only the background is bad", async () => {
    const id = await signUp({ full_name: "Still Here", gender: "female", country: "PK", study_level: "II", education_level: "phd", interests: 42 });
    const r = await db.query(`select full_name, gender, country, study_level from public.profiles where id = $1`, [id]);
    expect(r.rows[0]).toEqual({ full_name: "Still Here", gender: "female", country: "PK", study_level: "II" });
  });

  it("keeps the good items of a list, drops the rest, and removes repeats without changing the order", async () => {
    const id = await signUp({ full_name: "Mixed", interests: ["hadith", "nonsense", "quran", "hadith", 5, null], study_modes: ["in_person", "in_person"] });
    expect(await profile(id)).toMatchObject({ interests: ["hadith", "quran"], study_modes: ["in_person"] });
  });

  it("trims the city and ignores one that is too short or too long", async () => {
    expect((await profile(await signUp({ full_name: "C", city: "  Karachi  " }))).city).toBe("Karachi");
    expect((await profile(await signUp({ full_name: "C", city: " a " }))).city).toBeNull();
    expect((await profile(await signUp({ full_name: "C", city: "x".repeat(81) }))).city).toBeNull();
    expect((await profile(await signUp({ full_name: "C", city: "y".repeat(80) }))).city).toBe("y".repeat(80));
  });

  it("survives completely empty metadata", async () => {
    const r = await db.query<{ id: string }>(`insert into auth.users (raw_user_meta_data) values (null) returning id`);
    expect(await profile(r.rows[0].id)).toEqual(NOTHING);
  });
});

describe("the table itself refuses bad values", () => {
  it("rejects a code that is not on a list, an empty list, and a list with a stranger in it", async () => {
    for (const set of [
      `education_level = 'phd'`, `age_group = 'under_13'`, `interests = '{}'`, `interests = array['quran', 'cooking']`,
      `availability = array['morning', 'morning', 'morning', 'morning', 'morning', 'morning']`, `city = 'x'`,
    ]) {
      expect(await denied(db, student, `update profiles set ${set} where id = '${student}'`), set).toBe(true);
    }
  });
});

describe("who can read and change it", () => {
  it("a student can save and clear their own answers", async () => {
    await as(db, student, async () => {
      await db.exec(`update profiles set education_level = 'intermediate', interests = array['arabic', 'quran'], city = 'Multan' where id = '${student}'`);
    });
    expect(await profile(student)).toMatchObject({ education_level: "intermediate", interests: ["arabic", "quran"], city: "Multan" });
    await as(db, student, async () => {
      await db.exec(`update profiles set education_level = null, interests = null, city = null where id = '${student}'`);
    });
    expect(await profile(student)).toEqual(NOTHING);
  });

  it("another student cannot read or change them", async () => {
    const victim = await signUp({ full_name: "Victim", occupation: "homemaker", city: "Quetta" });
    const seen = await as(db, other, async () => (await db.query<{ id: string }>(`select id from profiles where occupation is not null`)).rows);
    expect(seen).toEqual([]);
    await as(db, other, async () => { await db.exec(`update profiles set occupation = 'employed' where id = '${victim}'`); });
    expect((await profile(victim)).occupation).toBe("homemaker");
  });

  it("the platform admin can read them", async () => {
    const id = await signUp({ full_name: "Visible", study_goal: "revise", availability: ["night"] });
    const rows = await as(db, admin, async () => (await db.query<Row>(`select study_goal, availability from profiles where id = '${id}'`)).rows);
    expect(rows).toEqual([{ study_goal: "revise", availability: ["night"] }]);
  });

  it("an academy staff member cannot read a student's background through the roster", async () => {
    const owner = await newUser(db, "academy owner");
    const a = (await db.query<{ id: string }>(`insert into academies (slug, name, status, owner_id) values ('bg-test', 'BG Test', 'active', $1) returning id`, [owner])).rows[0].id;
    await db.query(`insert into memberships (academy_id, user_id, role, status) values ($1, $2, 'academy_owner', 'active'), ($1, $3, 'student', 'active')`, [a, owner, student]);
    await as(db, student, async () => { await db.exec(`update profiles set city = 'Hidden' where id = '${student}'`); });
    const seen = await as(db, owner, async () => (await db.query<{ id: string }>(`select id from profiles where city is not null`)).rows);
    expect(seen).toEqual([]);
  });

  it("nobody can run the copy function from the API", async () => {
    expect(await denied(db, student, `select public.apply_student_details('${other}', '{"city": "Nowhere"}'::jsonb)`)).toBe(true);
  });
});

describe("the backfill", () => {
  // The last statement of the migration: it fills profiles that have no answers yet from their account metadata.
  const backfill = MIGRATION.slice(MIGRATION.indexOf("select public.apply_student_details(p.id"));

  it("restores answers that only the account metadata holds, and never overwrites a saved one", async () => {
    const early = await signUp({ full_name: "Early", occupation: "employed", interests: ["kids"], city: "Sialkot" });
    const edited = await signUp({ full_name: "Edited", occupation: "employed", city: "Sialkot" });
    for (const id of [early, edited]) await db.query(`update public.profiles set ${COLUMNS.map((c) => `${c} = null`).join(", ")} where id = $1`, [id]);
    await db.query(`update public.profiles set city = 'Quetta' where id = $1`, [edited]);

    await db.exec(backfill);

    expect(await profile(early)).toMatchObject({ occupation: "employed", interests: ["kids"], city: "Sialkot" });
    expect(await profile(edited)).toEqual({ ...NOTHING, city: "Quetta" });
  });
});
