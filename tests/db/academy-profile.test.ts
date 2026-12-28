import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 28: the answers the academy registration form collects, stored on the academy.

let db: Db;
let owner: string;
let other: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);

beforeAll(async () => {
  db = await createDb();
  owner = await newUser(db, "owner");
  other = await newUser(db, "other");
  await q(owner, `select register_academy('Noor Academy','noor-academy')`);
});

describe("academy profile columns", () => {
  it("are all empty for an academy that registered before the form asked", async () => {
    const [r] = await q(owner, `select academy_type, subjects, board, audience, teaching_modes, languages, established_year, student_range, teacher_range, owner_role, referral_source, terms_accepted_at from academies where slug = 'noor-academy'`);
    expect(Object.values(r).every((v) => v === null)).toBe(true);
  });

  it("let the owner save a full set of answers", async () => {
    await q(owner, `update academies set academy_type = 'madrasa', subjects = array['quran','hifz','darse_nizami'], board = 'wifaq',
      audience = array['brothers','children'], teaching_modes = array['live_online','in_person'], languages = array['ur','en'], established_year = 2008,
      student_range = '101-500', teacher_range = '6-20', owner_role = 'principal', referral_source = 'friend', terms_accepted_at = now()
      where slug = 'noor-academy'`);
    const [r] = await q(owner, `select academy_type, subjects, board, established_year, owner_role from academies where slug = 'noor-academy'`);
    expect(r).toEqual({ academy_type: "madrasa", subjects: ["quran", "hifz", "darse_nizami"], board: "wifaq", established_year: 2008, owner_role: "principal" });
  });

  it.each([
    ["an unknown academy type", `academy_type = 'school'`],
    ["an unknown subject", `subjects = array['quran','cooking']`],
    ["an empty subject list", `subjects = array[]::text[]`],
    ["an unknown board", `board = 'other-board'`],
    ["an unknown audience", `audience = array['adults']`],
    ["an unknown teaching mode", `teaching_modes = array['telepathy']`],
    ["an unknown language", `languages = array['xx']`],
    ["a year in the far future", `established_year = 3000`],
    ["a year before 1900", `established_year = 1500`],
    ["an unknown student range", `student_range = 'lots'`],
    ["an unknown teacher range", `teacher_range = '1000'`],
    ["an unknown role", `owner_role = 'janitor'`],
    ["an unknown referral source", `referral_source = 'billboard'`],
  ])("reject %s", async (_name, set) => {
    await expect(q(owner, `update academies set ${set} where slug = 'noor-academy'`)).rejects.toThrow(/check constraint|violates/i);
  });

  it("do not let someone else edit another academy's answers", async () => {
    const rows = await q(other, `update academies set board = 'tanzeem' where slug = 'noor-academy' returning id`);
    expect(rows).toHaveLength(0);
    const [r] = await q(owner, `select board from academies where slug = 'noor-academy'`);
    expect(r.board).toBe("wifaq");
  });

  it("still keep status, owner and address behind the platform administrator", async () => {
    await expect(q(owner, `update academies set status = 'active' where slug = 'noor-academy'`)).rejects.toThrow(/platform administrator/i);
  });
});

describe("the owner's private WhatsApp number (set_owner_phone)", () => {
  let reviewer: string;
  let admin: string;
  let academyId: string;

  beforeAll(async () => {
    reviewer = await newUser(db, "reviewer");
    admin = await newUser(db, "admin");
    await db.query(`insert into platform_admins (user_id) values ($1)`, [reviewer]);
    academyId = (await q(owner, `select id from academies where slug = 'noor-academy'`))[0].id;
    // A second member of the same academy: staff who are not the owner.
    await db.query(`insert into memberships (academy_id, user_id, role, status) values ($1, $2, 'academy_admin', 'active')`, [academyId, admin]);
  });

  it("is saved on the owner's own membership, not on the academy row", async () => {
    await q(owner, `select set_owner_phone($1, '+92 300 1234567')`, [academyId]);
    const [m] = await q(owner, `select phone from memberships where academy_id = $1 and role = 'academy_owner'`, [academyId]);
    expect(m.phone).toBe("+92 300 1234567");
    const cols = await q(owner, `select column_name from information_schema.columns where table_name = 'academies' and column_name like '%phone%'`);
    expect(cols).toHaveLength(0);
  });

  it("can be read by the platform administrator who reviews the academy", async () => {
    const [m] = await q(reviewer, `select phone from memberships where academy_id = $1 and role = 'academy_owner'`, [academyId]);
    expect(m.phone).toBe("+92 300 1234567");
  });

  it("can be cleared by saving an empty value", async () => {
    await q(owner, `select set_owner_phone($1, '   ')`, [academyId]);
    const [m] = await q(owner, `select phone from memberships where academy_id = $1 and role = 'academy_owner'`, [academyId]);
    expect(m.phone).toBeNull();
  });

  it("rejects something that is not a phone number", async () => {
    await expect(q(owner, `select set_owner_phone($1, 'call me maybe')`, [academyId])).rejects.toThrow(/valid phone/i);
  });

  it("cannot be set by anyone who is not the owner, even academy staff", async () => {
    await expect(q(other, `select set_owner_phone($1, '+923001234567')`, [academyId])).rejects.toThrow(/owner/i);
    await expect(q(admin, `select set_owner_phone($1, '+923001234567')`, [academyId])).rejects.toThrow(/owner/i);
  });

  it("is not callable while signed out", async () => {
    await expect(q(null, `select set_owner_phone($1, '+923001234567')`, [academyId])).rejects.toThrow(/permission denied/i);
  });

  it("is hidden from someone who is not part of the academy", async () => {
    await q(owner, `select set_owner_phone($1, '+923001234567')`, [academyId]);
    const rows = await q(other, `select phone from memberships where academy_id = $1 and role = 'academy_owner'`, [academyId]);
    expect(rows).toHaveLength(0);
  });
});
