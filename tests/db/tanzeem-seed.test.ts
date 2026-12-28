import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, type Db } from "./harness";

// supabase/seed/tanzeem-ul-madaris.sql is run by hand in the Supabase SQL editor, so it is tested here against the real migrations.
const SEED = readFileSync(path.resolve(__dirname, "../../supabase/seed/tanzeem-ul-madaris.sql"), "utf8");
const ARABIC_SCRIPT = /[؀-ۿ]/;

let db: Db;
const rows = async <T>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;

beforeAll(async () => {
  db = await createDb();
  // Kanz-ul-Madaris exists on the live site, added in the admin with an English name only.
  await db.exec(`insert into boards (slug, name_en, status) values ('kanz-ul-madaris', 'Kanz-ul-Madaris', 'published')`);
  await db.exec(SEED);
});

describe("Tanzeem-ul-Madaris seed", () => {
  it("adds one published board, listed after Kanz-ul-Madaris", async () => {
    const [b] = await rows<{ status: string; name_ur: string; name_ar: string }>(`select status, name_ur, name_ar from boards where slug = 'tanzeem-ul-madaris'`);
    expect(b.status).toBe("published");
    expect(b.name_ur).toMatch(ARABIC_SCRIPT);
    expect(b.name_ar).toMatch(ARABIC_SCRIPT);
    const order = await rows<{ slug: string }>(`select slug from boards where status = 'published' order by sort_order, name_en`);
    expect(order.map((r) => r.slug)).toEqual(["kanz-ul-madaris", "tanzeem-ul-madaris"]);
  });

  it("adds the eight years in order, each with an Urdu and an Arabic name, and no subjects", async () => {
    const lv = await rows<{ slug: string; name_en: string; name_ur: string; name_ar: string }>(
      `select l.slug, l.name_en, l.name_ur, l.name_ar from levels l join boards b on b.id = l.board_id where b.slug = 'tanzeem-ul-madaris' order by l.sort_order`);
    expect(lv.map((l) => l.slug)).toEqual(["aama-awal", "aama-dom", "khassa-awal", "khassa-dom", "aliya-awal", "aliya-dom", "alamiya-awal", "alamiya-dom"]);
    for (const l of lv) {
      expect(l.name_ur).toMatch(ARABIC_SCRIPT);
      expect(l.name_ar).toMatch(ARABIC_SCRIPT);
      // The home page splits the English name at " - " into the year and its traditional darja name.
      expect(l.name_en.split(" - ")[0]).toMatch(/^(Aama|Khassa|Aliya|Alamiya) (Awal|Dom)$/);
    }
    const [{ n }] = await rows<{ n: number }>(`select count(*)::int n from level_subjects ls join levels l on l.id = ls.level_id join boards b on b.id = l.board_id where b.slug = 'tanzeem-ul-madaris'`);
    expect(n).toBe(0);
  });

  it("uses the same names for the years as the Kanz-ul-Madaris library, so the two boards read alike", async () => {
    // These are the English names the live site shows for Kanz-ul-Madaris (library page, checked 2026-11-15).
    const kanz = ["Aama Awal", "Aama Dom", "Khassa Awal", "Khassa Dom", "Aliya Awal", "Aliya Dom", "Alamiya Awal", "Alamiya Dom"];
    const lv = await rows<{ name_en: string }>(`select l.name_en from levels l join boards b on b.id = l.board_id where b.slug = 'tanzeem-ul-madaris' order by l.sort_order`);
    expect(lv.map((l) => l.name_en.split(" - ")[0])).toEqual(kanz);
  });

  it("fills the Urdu and Arabic name of Kanz-ul-Madaris when they are empty, and never replaces one that is set", async () => {
    const [k] = await rows<{ name_ur: string; name_ar: string }>(`select name_ur, name_ar from boards where slug = 'kanz-ul-madaris'`);
    expect(k.name_ur).toBe("کنز المدارس");
    expect(k.name_ar).toBe("كنز المدارس");
    await db.exec(`update boards set name_ur = 'Edited by the admin' where slug = 'kanz-ul-madaris'`);
    await db.exec(SEED);
    const [after] = await rows<{ name_ur: string }>(`select name_ur from boards where slug = 'kanz-ul-madaris'`);
    expect(after.name_ur).toBe("Edited by the admin");
  });

  it("is safe to run again: no duplicates, and nothing an admin changed is overwritten", async () => {
    await db.exec(`update levels set name_ur = 'Changed' where slug = 'aama-awal' and board_id = (select id from boards where slug = 'tanzeem-ul-madaris')`);
    await db.exec(SEED);
    expect((await rows<{ n: number }>(`select count(*)::int n from boards where slug = 'tanzeem-ul-madaris'`))[0].n).toBe(1);
    expect((await rows<{ n: number }>(`select count(*)::int n from levels l join boards b on b.id = l.board_id where b.slug = 'tanzeem-ul-madaris'`))[0].n).toBe(8);
    expect((await rows<{ name_ur: string }>(`select l.name_ur from levels l join boards b on b.id = l.board_id where b.slug = 'tanzeem-ul-madaris' and l.slug = 'aama-awal'`))[0].name_ur).toBe("Changed");
  });

  it("works on a database that has no Kanz-ul-Madaris yet", async () => {
    const fresh = await createDb();
    await fresh.exec(SEED);
    expect((await fresh.query<{ n: number }>(`select count(*)::int n from levels`)).rows[0].n).toBe(8);
    await fresh.close();
  });

  it("is readable by visitors who are not signed in", async () => {
    const seen = await as(db, null, async () => (await db.query<{ n: number }>(`select count(*)::int n from levels l join boards b on b.id = l.board_id where b.slug = 'tanzeem-ul-madaris'`)).rows[0].n);
    expect(seen).toBe(8);
  });
});
