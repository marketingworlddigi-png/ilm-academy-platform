import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, newUser, type Db } from "./harness";

// The paste-and-run script that creates the real academy (supabase/ops/create-house-academy.sql) is proven here on the
// same schema the migrations build, so what the owner pastes into the Supabase SQL editor has already run once.
const FILE = readFileSync(join(process.cwd(), "supabase", "ops", "create-house-academy.sql"), "utf8");
const PLACEHOLDER = "PUT-YOUR-EMAIL-HERE";
const SLUG = "al-hikma-quran-academy";

let db: Db;
let owner: string, ownerEmail: string;

const run = (email: string) => db.exec(FILE.split(PLACEHOLDER).join(email));
const one = async <T = any>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];

beforeAll(async () => {
  db = await createDb();
  owner = await newUser(db, "Owner");
  ownerEmail = (await one<{ email: string }>(`select email from auth.users where id=$1`, [owner])).email;
});

describe("create-house-academy.sql", () => {
  it("still has the email placeholder in it, so nobody can run it by accident", async () => {
    expect(FILE).toContain(PLACEHOLDER);
    await expect(db.exec(FILE)).rejects.toThrow(/No account found/);
    expect((await db.query(`select 1 from public.academies where slug=$1`, [SLUG])).rows).toHaveLength(0);
  });

  it("stops with a plain message for an email that has no account, and changes nothing", async () => {
    await expect(run("nobody@example.test")).rejects.toThrow(/No account found with the email "nobody@example.test"/);
    expect((await db.query(`select 1 from public.academies where slug=$1`, [SLUG])).rows).toHaveLength(0);
    expect((await db.query(`select 1 from public.platform_admins`)).rows).toHaveLength(0);
  });

  it("makes the owner a platform admin and creates an active, unbilled academy they own", async () => {
    await run(ownerEmail.toUpperCase());
    expect((await db.query(`select 1 from public.platform_admins where user_id=$1`, [owner])).rows).toHaveLength(1);
    const a = await one(`select id, name, status, owner_id, deleted_at from public.academies where slug=$1`, [SLUG]);
    expect(a).toMatchObject({ name: "Al Hikma Quran Academy", status: "active", owner_id: owner, deleted_at: null });
    const m = await db.query(`select role, status from public.memberships where academy_id=$1 and user_id=$2`, [a.id, owner]);
    expect(m.rows).toEqual([{ role: "academy_owner", status: "active" }]);
    // never a trial that runs out: active, no trial end, no paid-through date, on the plan with no limits
    const s = await one(
      `select s.status, s.trial_ends_at, s.paid_through, p.code, p.max_courses, p.max_teachers
         from public.academy_subscriptions s join public.academy_plans p on p.id = s.plan_id where s.academy_id=$1`, [a.id]);
    expect(s).toMatchObject({ status: "active", trial_ends_at: null, paid_through: null, code: "scale", max_courses: null, max_teachers: null });
    expect((await one(`select public.academy_billing_state($1) as s, public.academy_is_live($1) as live`, [a.id]))).toEqual({ s: "active", live: true });
    expect((await db.query(`select 1 from public.audit_logs where action='academy.house_created' and academy_id=$1`, [a.id])).rows).toHaveLength(1);
  });

  it("then takes a free-trial request through the same database function the site calls", async () => {
    const id = await one<{ id: string }>(`select submit_enquiry($1,'Test Parent','+15551234567',null,'Do you teach Tajweed to adults?') as id`, [SLUG]);
    expect(id.id).toBeTruthy();
  });

  it("refuses to run twice and leaves the first academy exactly as it was", async () => {
    const before = await one(`select id, updated_at from public.academies where slug=$1`, [SLUG]);
    await expect(run(ownerEmail)).rejects.toThrow(/already exists/);
    expect(await one(`select id, updated_at from public.academies where slug=$1`, [SLUG])).toEqual(before);
    expect((await db.query(`select 1 from public.academies where slug=$1`, [SLUG])).rows).toHaveLength(1);
  });

  it("works for someone who is already a platform admin (no duplicate admin row, no error)", async () => {
    const second = await newUser(db, "Second");
    const email = (await one<{ email: string }>(`select email from auth.users where id=$1`, [second])).email;
    await db.query(`insert into public.platform_admins (user_id) values ($1)`, [second]);
    await db.query(`update public.academies set deleted_at = now(), status = 'suspended' where slug=$1`, [SLUG]);
    await db.query(`update public.academies set slug = 'old-copy' where slug=$1`, [SLUG]);
    await run(email);
    expect((await db.query(`select 1 from public.platform_admins where user_id=$1`, [second])).rows).toHaveLength(1);
    expect(await one(`select owner_id, status from public.academies where slug=$1`, [SLUG])).toEqual({ owner_id: second, status: "active" });
  });

  it("has a Part 3 that hides the academy and nothing else when the dashes are removed", async () => {
    const part3 = FILE.slice(FILE.indexOf("-- update public.academies set deleted_at"))
      .split("\n").filter((l) => l.startsWith("-- update") || l.startsWith("-- where")).map((l) => l.replace(/^-- /, "")).join("\n");
    expect(part3).toContain("update public.academies set deleted_at");
    await db.exec(part3);
    expect(await one(`select status, deleted_at is not null as hidden from public.academies where slug=$1`, [SLUG])).toEqual({ status: "suspended", hidden: true });
    expect((await db.query(`select 1 from public.academies where slug='old-copy'`)).rows).toHaveLength(1);
  });
});
