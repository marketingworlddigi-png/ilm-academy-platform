import { beforeAll, describe, expect, it } from "vitest";
import { COURSES } from "@/content/academy/courses";
import { siteCourseImports } from "@/modules/academy-platform/site-courses";
import { as, createDb, newUser, type Db } from "./harness";

/**
 * The dashboard button "Add these courses" calls create_course_from_outline once per website course, then saves the long description.
 * This runs the same calls against the real schema: every course is accepted on the owner's own (Scale) plan, arrives as a draft,
 * a second press adds nothing new, and only the owner's staff can do it.
 */
let db: Db;
let owner: string, stranger: string;
let academy: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const add = (user: string | null, c: ReturnType<typeof siteCourseImports>[number]) =>
  q(user, `select create_course_from_outline($1,$2,$3,$4,$5::jsonb) id`, [academy, c.title, c.slug, c.summary, JSON.stringify(c.outline)]).then((r) => r[0].id as string);

beforeAll(async () => {
  db = await createDb();
  [owner, stranger] = await Promise.all(["owner", "stranger"].map((n) => newUser(db, n)));
  academy = (await q(owner, `select register_academy('Al Hikma Quran Academy','al-hikma-quran-academy') r`))[0].r;
  await db.exec(`update academies set status='active' where slug='al-hikma-quran-academy'`);
  await su(`update academy_subscriptions set plan_id = (select id from academy_plans where code='scale') where academy_id=$1`, [academy]);
});

describe("adding the website's courses to the owner's academy", () => {
  const all = siteCourseImports();

  it("accepts every course, as a draft, with its lessons in order", async () => {
    for (const c of all) await add(owner, c);
    const rows = await su(`select slug, title, status from courses where academy_id=$1 and deleted_at is null order by created_at`, [academy]);
    expect(rows.map((r) => r.slug)).toEqual(COURSES.map((c) => c.slug));
    expect(new Set(rows.map((r) => r.status))).toEqual(new Set(["draft"]));
    const first = (await su(`select id from courses where academy_id=$1 and slug=$2`, [academy, all[0].slug]))[0].id;
    const lessons = await su(`select l.title from lessons l join course_modules m on m.id=l.module_id where l.course_id=$1 order by m.position, l.position`, [first]);
    expect(lessons.map((l) => l.title)).toEqual(all[0].outline[0].lessons);
  });

  it("lets the owner save the long description on each course", async () => {
    for (const c of all) {
      const r = await q(owner, `update courses set description=$1 where academy_id=$2 and slug=$3 returning id`, [c.description, academy, c.slug]);
      expect(r, c.slug).toHaveLength(1);
    }
    const d = (await su(`select description from courses where academy_id=$1 and slug=$2`, [academy, all[0].slug]))[0].description;
    expect(d).toContain(COURSES[0].answer);
  });

  it("adds nothing new on a second press: the same address is refused", async () => {
    expect(await failure(owner, `select create_course_from_outline($1,$2,$3,$4,$5::jsonb)`, [academy, all[0].title, all[0].slug, all[0].summary, JSON.stringify(all[0].outline)]))
      .toMatch(/already have a course with that web address/);
    expect((await su(`select count(*)::int n from courses where academy_id=$1 and deleted_at is null`, [academy]))[0].n).toBe(COURSES.length);
  });

  it("is refused for someone who is not on the academy's staff", async () => {
    const before = (await su(`select count(*)::int n from courses`))[0].n;
    expect(await failure(stranger, `select create_course_from_outline($1,'Extra course','extra-course',null,$2::jsonb)`, [academy, JSON.stringify(all[0].outline)])).not.toBeNull();
    expect((await su(`select count(*)::int n from courses`))[0].n).toBe(before);
  });
});
