import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 27: the "is this web address taken?" check the academy sign-up form runs before it creates an account.

let db: Db;
let owner: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);

beforeAll(async () => {
  db = await createDb();
  owner = await newUser(db, "owner");
  await q(owner, `select register_academy('Noor Academy','noor-academy')`);
});

describe("academy_slug_taken", () => {
  it("says yes for an address in use, whatever its case or spacing, and no for a free one", async () => {
    expect((await q(null, `select academy_slug_taken('noor-academy') t`))[0].t).toBe(true);
    expect((await q(null, `select academy_slug_taken('  Noor-Academy ') t`))[0].t).toBe(true);
    expect((await q(null, `select academy_slug_taken('free-address') t`))[0].t).toBe(false);
    expect((await q(null, `select academy_slug_taken(null) t`))[0].t).toBe(false);
  });

  it("works for a visitor who has no account yet, and gives away nothing but yes or no", async () => {
    const rows = await q(null, `select academy_slug_taken('noor-academy') as taken`);
    expect(Object.keys(rows[0])).toEqual(["taken"]);
  });
});
