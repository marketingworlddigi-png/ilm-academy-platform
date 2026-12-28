import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

let db: Db;
let owner: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);

beforeAll(async () => {
  db = await createDb();
  owner = await newUser(db, "owner");
  await q(owner, `select register_academy('Noor Academy','noor-academy') r`);
});

describe("academy_storefront and the app name (migration 37)", () => {
  it("returns nothing for an academy that is not live yet", async () => {
    expect((await q(null, `select academy_storefront('noor-academy') s`))[0].s).toBeNull();
  });

  it("gives anyone the short name once the academy is live, null until one is chosen", async () => {
    await db.exec(`update academies set status='active' where slug='noor-academy'`);
    const before = (await q(null, `select academy_storefront('noor-academy') s`))[0].s;
    expect(before).toMatchObject({ slug: "noor-academy", name: "Noor Academy", app_short_name: null });
    expect(Object.keys(before)).toContain("app_short_name");

    await q(owner, `update academies set app_short_name='Noor' where slug='noor-academy'`);
    const after = (await q(null, `select academy_storefront('noor-academy') s`))[0].s;
    expect(after.app_short_name).toBe("Noor");
    // the rest of what the public page reads is still there
    expect(after).toMatchObject({ show_brand: true, courses: 0, students: 0, teachers: 0 });
  });
});
