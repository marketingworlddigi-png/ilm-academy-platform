import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";
import { COURSES, courseBySlug } from "@/content/academy/courses";
import { toImport } from "@/modules/academy-platform/site-courses";

/**
 * supabase/ops/refresh-site-course-descriptions.sql: the owner pastes it into the Supabase SQL editor to replace the old "Ages:" and
 * "Class length: 45 to 60 minutes" text that was stored when the 18 website courses were first imported. It is run here on the real
 * schema, part by part, so a script that would stop with a syntax error in the editor fails here first.
 */
const read = (name: string) => readFileSync(join(process.cwd(), "supabase", "ops", name), "utf8").replace(/\r\n/g, "\n");
const SCRIPT = read("refresh-site-course-descriptions.sql");
const HOUSE = read("create-house-academy.sql");

const part = (n: number): string => {
  const hit = SCRIPT.split(/^-- =+\n-- PART /m).slice(1).find((p) => p.startsWith(`${n}`));
  if (!hit) throw new Error(`no PART ${n}`);
  return hit.replace(/^\d: [A-Z]+[^\n]*\n(--[^\n]*\n)*/, "");
};

const OLD_TEXT = (title: string) =>
  `${title} lessons online.\n\nAges: From age 8, adults welcome\nClass length: 45 to 60 minutes\nLevel: Complete beginner to intermediate\n\nHow a lesson goes\nOld text.`;
const HAND_EDITED = "tajweed"; // the owner rewrote this one by hand: no old lines left, so the script must not touch it
const WRITTEN = COURSES.map((c) => c.slug);

let db: Db;
let admin: string;
let house: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const root = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const draft = async (slug: string, title: string) =>
  (await q(admin, `select create_course_from_outline($1,$2,$3,$4,$5::jsonb) id`, [house, title, slug, `${title} summary`, JSON.stringify([{ title: "Basics", lessons: ["One lesson"] }])]))[0].id as string;

beforeAll(async () => {
  db = await createDb();
  admin = await newUser(db, "admin");
  const email = (await root(`select email from auth.users where id=$1`, [admin]))[0].email;
  await db.exec(HOUSE.split("PUT-YOUR-EMAIL-HERE").join(email));
  house = (await root(`select id from academies where slug='al-hikma-quran-academy'`))[0].id;
  for (const slug of WRITTEN) {
    await draft(slug, `Course ${slug}`);
    await root(`update courses set description=$1 where slug=$2`, [slug === HAND_EDITED ? "My own words about Tajweed." : OLD_TEXT(slug), slug]);
  }
  await draft("my-own-extra-course", "A course that is not on the website");
  await root(`update courses set description=$1 where slug='my-own-extra-course'`, [OLD_TEXT("extra")]);
  // One course is already published: updating its text must leave it published and its review fields alone.
  await root(`update courses set status='published', review_status='approved', reviewed_at=now() where slug='quran-reading'`);
});

describe("refresh-site-course-descriptions.sql", () => {
  it("lists exactly the website's written slugs", () => {
    expect(WRITTEN).toHaveLength(18);
    for (const slug of WRITTEN) expect(SCRIPT, slug).toContain(`'${slug}'`);
  });

  it("PART 1 shows which courses still have the old lines, and the length line students see", async () => {
    const rows = await root(part(1));
    expect(rows).toHaveLength(18);
    expect(rows.filter((r) => r.will_be_updated)).toHaveLength(17);
    expect(rows.find((r) => r.slug === HAND_EDITED).will_be_updated).toBe(false);
    expect(rows.find((r) => r.slug === "arabic-language").length_line_today).toBe("Class length: 45 to 60 minutes");
    expect(rows.find((r) => r.slug === "quran-reading").status).toBe("published");
  });

  it("PART 2 rewrites the 17 old descriptions to the current text and touches nothing else", async () => {
    const rows = await root(part(2));
    expect(rows.map((r) => r.slug).sort()).toEqual(WRITTEN.filter((s) => s !== HAND_EDITED).sort());
    for (const slug of WRITTEN.filter((s) => s !== HAND_EDITED)) {
      const d = (await root(`select description from courses where slug=$1`, [slug]))[0].description as string;
      expect(d, slug).toBe(toImport(courseBySlug(slug)!).description);
      expect(d, slug).toContain("Lesson length: 30 minutes");
      expect(d, slug).not.toMatch(/Ages: |Class length: |45 to 60/);
    }
    // The hand-edited course and the course that is not on the website keep exactly what they had.
    expect((await root(`select description from courses where slug=$1`, [HAND_EDITED]))[0].description).toBe("My own words about Tajweed.");
    expect((await root(`select description from courses where slug='my-own-extra-course'`))[0].description).toBe(OLD_TEXT("extra"));
    // A published course stays published, and its review fields are unchanged.
    const pub = (await root(`select status::text s, review_status r from courses where slug='quran-reading'`))[0];
    expect(pub).toEqual({ s: "published", r: "approved" });
    const others = await root(`select status::text s from courses where slug <> 'quran-reading'`);
    expect(others.every((r) => r.s === "draft")).toBe(true);
  });

  it("PART 3 reports nothing old left, and running PART 2 again changes nothing", async () => {
    const [c] = await root(part(3));
    expect(Number(c.still_old)).toBe(0);
    expect(Number(c.now_30_minutes)).toBe(17);
    expect(Number(c.house_courses_checked)).toBe(18);
    expect(await root(part(2))).toHaveLength(0);
  });
});
