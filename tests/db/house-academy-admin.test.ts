import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 49: the platform owner's own academy is not a customer. Run on the same schema the migrations build, as the signed-in
// user, so the grants, the row-level security and the guards are part of what is proved.
const OPS = readFileSync(join(process.cwd(), "supabase", "ops", "create-house-academy.sql"), "utf8");
const MIGRATION = readFileSync(join(process.cwd(), "supabase", "migrations", "20261220000049_house_academy.sql"), "utf8");
const SLUG = "al-hikma-quran-academy";

let db: Db;
let admin: string, adminEmail: string, partnerOwner: string, partnerEmail: string, stranger: string, student: string;
let house: string, partner: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const root = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];

beforeAll(async () => {
  db = await createDb();
  [admin, partnerOwner, stranger, student] = await Promise.all(["admin", "partner owner", "stranger", "student"].map((n) => newUser(db, n)));
  adminEmail = (await root(`select email from auth.users where id=$1`, [admin]))[0].email;
  partnerEmail = (await root(`select email from auth.users where id=$1`, [partnerOwner]))[0].email;
  // The real script: makes the account an administrator and creates the house academy on the biggest plan, never billed.
  await db.exec(OPS.split("PUT-YOUR-EMAIL-HERE").join(adminEmail));
  house = (await root(`select id from academies where slug=$1`, [SLUG]))[0].id;
  // One partner academy, approved the normal way, paying on a monthly plan.
  partner = (await q(partnerOwner, `select register_academy('Noor Academy','noor-academy') id`))[0].id;
  await q(admin, `select review_academy($1,'active',null)`, [partner]);
  await root(`update academy_subscriptions set status='active', paid_through = now() + interval '20 days' where academy_id=$1`, [partner]);
});

describe("the house academy marker", () => {
  it("is set by the create script, and the script's academy is the only one carrying it", async () => {
    expect((await root(`select is_house from academies where id=$1`, [house]))[0].is_house).toBe(true);
    expect((await root(`select count(*)::int n from academies where is_house`))[0].n).toBe(1);
  });

  it("can belong to one academy only", async () => {
    await expect(db.query(`update academies set is_house = true where id=$1`, [partner])).rejects.toThrow(/academies_one_house_idx|duplicate/);
  });

  it("can be changed only by a platform administrator, never by an academy owner", async () => {
    expect(await failure(partnerOwner, `update academies set is_house = true where id=$1`, [partner])).toMatch(/platform administrator|0 rows|only/i);
    expect((await root(`select is_house from academies where id=$1`, [partner]))[0].is_house).toBe(false);
    // someone else's academy: row-level security hides it, so nothing changes (and nothing can be learned)
    await failure(partnerOwner, `update academies set is_house = false where id=$1`, [house]);
    expect((await root(`select is_house from academies where id=$1`, [house]))[0].is_house).toBe(true);
  });

  it("is set by migration step 5 on an academy that already exists, and is not set on any other", async () => {
    const step5 = MIGRATION.split("-- 5. mark the existing academy")[1];
    expect(step5).toBeTruthy();
    await root(`update academies set is_house = false where id=$1`, [house]);
    await db.exec(step5);
    expect((await root(`select is_house from academies where id=$1`, [house]))[0].is_house).toBe(true);
    expect((await root(`select is_house from academies where id=$1`, [partner]))[0].is_house).toBe(false);
  });
});

describe("the house academy is never billed, re-planned or suspended through the app", () => {
  it("cannot be suspended or rejected by an administrator", async () => {
    expect(await failure(admin, `select review_academy($1,'suspended','test')`, [house])).toMatch(/your own academy/);
    expect(await failure(admin, `select review_academy($1,'rejected','test')`, [house])).toMatch(/your own academy/);
    expect((await root(`select status from academies where id=$1`, [house]))[0].status).toBe("active");
    expect(await failure(admin, `select review_academy($1,'active',null)`, [house])).toBeNull();
  });

  it("cannot be moved to another plan, extended or invoiced", async () => {
    const plan = (await root(`select id from academy_plans where code='starter'`))[0].id;
    expect(await failure(admin, `select set_academy_plan($1,$2)`, [house, plan])).toMatch(/no plan, trial or billing/);
    expect(await failure(admin, `select extend_academy_subscription($1,30,'x')`, [house])).toMatch(/no plan, trial or billing/);
    const owner = (await root(`select owner_id from academies where id=$1`, [house]))[0].owner_id;
    expect(await failure(owner, `select create_academy_invoice($1,1)`, [house])).toMatch(/no plan, trial or billing/);
    const sub = (await root(`select s.status, s.trial_ends_at, s.paid_through, p.code from academy_subscriptions s join academy_plans p on p.id=s.plan_id where s.academy_id=$1`, [house]))[0];
    expect(sub).toMatchObject({ status: "active", trial_ends_at: null, paid_through: null, code: "scale" });
  });

  it("still lets the database owner repair it by hand in the SQL editor", async () => {
    await root(`update academy_subscriptions set note='repaired by hand' where academy_id=$1`, [house]);
    expect((await root(`select note from academy_subscriptions where academy_id=$1`, [house]))[0].note).toBe("repaired by hand");
  });

  it("leaves partner academies exactly as before", async () => {
    expect(await failure(admin, `select extend_academy_subscription($1,10,'comp')`, [partner])).toBeNull();
    expect(await failure(admin, `select review_academy($1,'suspended','test')`, [partner])).toBeNull();
    await q(admin, `select review_academy($1,'active',null)`, [partner]);
  });
});

describe("the platform numbers count partner academies only", () => {
  it("leaves the house academy out of academies, money and learning", async () => {
    const o = (await q(admin, `select platform_overview() o`))[0].o;
    expect(o.academies).toMatchObject({ total: 1, active: 1, pending: 0 });
    expect(o.billing.paying).toBe(1);
    expect(o.billing.trial).toBe(0);
    // Only the partner's own plan is counted: never the house academy's plan.
    const partnerPrice = (await root(`select p.price_paisa from academy_subscriptions s join academy_plans p on p.id=s.plan_id where s.academy_id=$1`, [partner]))[0].price_paisa;
    expect(o.billing.mrr_paisa).toBe(partnerPrice);
  });

  it("does not add the house academy's students and courses to the platform totals", async () => {
    await root(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student','active')`, [house, student]);
    const o = (await q(admin, `select platform_overview() o`))[0].o;
    expect(o.learning.students).toBe(0);
    await root(`insert into memberships (academy_id,user_id,role,status) values ($1,$2,'student','active')`, [partner, stranger]);
    const o2 = (await q(admin, `select platform_overview() o`))[0].o;
    expect(o2.learning.students).toBe(1);
  });

  it("lists the house academy first and says which row it is", async () => {
    const rows = await q(admin, `select slug, is_house, plan_code from platform_academies()`);
    expect(rows.map((r) => r.slug)).toEqual([SLUG, "noor-academy"]);
    expect(rows[0]).toMatchObject({ is_house: true, plan_code: "scale" });
    expect(rows[1]).toMatchObject({ is_house: false });
  });

  it("gives the your-academy panel its own numbers", async () => {
    await root(`insert into enquiries (academy_id, full_name, phone, message) values ($1,'Test Parent','+15551234567','Do you teach Tajweed to adults?')`, [house]);
    const h = (await q(admin, `select platform_house() h`))[0].h;
    expect(h).toMatchObject({ slug: SLUG, name: "Al Hikma Quran Academy", status: "active", students: 1, teachers: 0, courses_published: 0, requests_new: 1 });
  });

  it("is for platform administrators only", async () => {
    for (const who of [partnerOwner, stranger, student]) {
      expect(await failure(who, `select platform_house()`)).toMatch(/Not allowed/);
      expect(await failure(who, `select * from platform_academies()`)).toMatch(/Not allowed/);
    }
    expect(await failure(null, `select platform_house()`)).toMatch(/permission denied/);
    expect(await failure(null, `select admin_create_academy('X Academy','x-academy','a@b.co')`)).toMatch(/permission denied/);
  });
});

describe("adding a partner academy", () => {
  it("creates it active on the default plan with the normal trial and the owner as its owner", async () => {
    const newOwner = await newUser(db, "second owner");
    const email = (await root(`select email from auth.users where id=$1`, [newOwner]))[0].email as string;
    const id = (await q(admin, `select admin_create_academy('  Hikmah North ','Hikmah-North',$1) id`, [email.toUpperCase()]))[0].id as string;
    const a = (await root(`select name, slug, status, owner_id, is_house from academies where id=$1`, [id]))[0];
    expect(a).toMatchObject({ name: "Hikmah North", slug: "hikmah-north", status: "active", owner_id: newOwner, is_house: false });
    expect((await root(`select role, status from memberships where academy_id=$1 and user_id=$2`, [id, newOwner]))).toEqual([{ role: "academy_owner", status: "active" }]);
    const s = (await root(`select p.code, s.status, (s.trial_ends_at - now()) > interval '13 days' as long, (s.trial_ends_at - now()) < interval '15 days' as short
                            from academy_subscriptions s join academy_plans p on p.id=s.plan_id where s.academy_id=$1`, [id]))[0];
    expect(s).toEqual({ code: "starter", status: "trialing", long: true, short: true });
    expect((await root(`select 1 from audit_logs where action='academy.created_by_admin' and academy_id=$1 and actor_id=$2`, [id, admin])).length).toBe(1);
    // it is a partner: counted in the platform numbers, and in trial
    const o = (await q(admin, `select platform_overview() o`))[0].o;
    expect(o.academies).toMatchObject({ total: 2, active: 2 });
    expect(o.billing.trial).toBe(1);
  });

  it("is for platform administrators only", async () => {
    for (const who of [partnerOwner, stranger, student]) {
      expect(await failure(who, `select admin_create_academy('Z Academy','z-academy',$1)`, [partnerEmail])).toMatch(/Not allowed/);
    }
  });

  it("explains in plain words what is wrong", async () => {
    expect(await failure(admin, `select admin_create_academy('A','a-academy',$1)`, [partnerEmail])).toMatch(/name of 2 to 120/);
    expect(await failure(admin, `select admin_create_academy('Good Academy','Bad Address',$1)`, [partnerEmail])).toMatch(/3 to 40 lowercase/);
    expect(await failure(admin, `select admin_create_academy('Good Academy','admin',$1)`, [partnerEmail])).toMatch(/reserved/);
    expect(await failure(admin, `select admin_create_academy('Good Academy','noor-academy',$1)`, [partnerEmail])).toMatch(/already used/);
    expect(await failure(admin, `select admin_create_academy('Good Academy',$2,$1)`, ["not an email", "good-academy"])).toMatch(/email address the owner signed up with/);
    expect(await failure(admin, `select admin_create_academy('Good Academy','good-academy','nobody@example.test')`)).toMatch(/no account with that email/);
    expect((await root(`select 1 from academies where slug='good-academy'`)).length).toBe(0);
  });

  it("never makes the new academy the house academy", async () => {
    expect((await root(`select count(*)::int n from academies where is_house`))[0].n).toBe(1);
  });
});
