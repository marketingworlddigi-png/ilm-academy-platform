import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";
import { COURSES } from "@/content/academy/courses";

/**
 * The two scripts the owner pastes into the Supabase SQL editor (supabase/ops): publish the website's course drafts, and remove the
 * test course and batch. They are run here on the real schema, part by part and then as whole files, so a script that would stop with a
 * syntax error in the editor fails here first.
 */
const OPS = join(process.cwd(), "supabase", "ops");
const read = (name: string) => readFileSync(join(OPS, name), "utf8").replace(/\r\n/g, "\n");
const PUBLISH = read("publish-site-course-drafts.sql");
const REMOVE = read("remove-zz-test-course-batch.sql");
const HOUSE = read("create-house-academy.sql");

/** The text of one "PART n" block, header comments included. */
const part = (script: string, n: number): string => {
  const pieces = script.split(/^-- =+\n-- PART /m).slice(1);
  const hit = pieces.find((p) => p.startsWith(`${n}`));
  if (!hit) throw new Error(`no PART ${n}`);
  return hit;
};
/** Lines of a PART that would run if pasted: not blank, not a comment. The first line is the header text the split cut the dashes from. */
const live = (text: string) => text.split("\n").slice(1).filter((l) => l.trim() && !l.startsWith("--"));
/** A commented-out block with its dashes taken off, the way the owner would do it on purpose. */
const uncomment = (text: string) =>
  text.split("\n").filter((l) => /^--\s+(update|set|from|where|and|returning|delete)\b/.test(l)).map((l) => l.replace(/^--/, "")).join("\n");

let db: Db;
let admin: string, student: string;
let house: string;
const WRITTEN = COURSES.map((c) => c.slug);

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const root = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const draft = async (slug: string, title: string, lessons = ["One lesson"]) =>
  (await q(admin, `select create_course_from_outline($1,$2,$3,$4,$5::jsonb) id`, [house, title, slug, `${title} summary`, JSON.stringify([{ title: "Basics", lessons }])]))[0].id as string;

beforeAll(async () => {
  db = await createDb();
  [admin, student] = await Promise.all(["admin", "student"].map((n) => newUser(db, n)));
  const email = (await root(`select email from auth.users where id=$1`, [admin]))[0].email;
  await db.exec(HOUSE.split("PUT-YOUR-EMAIL-HERE").join(email));
  house = (await root(`select id from academies where slug='al-hikma-quran-academy'`))[0].id;
});

describe("publish-site-course-drafts.sql", () => {
  const EMPTY = "salah"; // a written course whose draft has no lessons yet: the script must leave it alone
  const READY = WRITTEN.filter((x) => x !== EMPTY);

  beforeAll(async () => {
    for (const slug of WRITTEN) await draft(slug, `Written ${slug}`);
    await draft("my-own-extra-course", "A course that is not on the website");
    await root(`delete from lessons where course_id=(select id from courses where slug=$1)`, [EMPTY]);
  });

  it("has exactly the website's written slugs in its list", () => {
    expect(WRITTEN).toHaveLength(18);
    for (const slug of WRITTEN) expect(PUBLISH, slug).toContain(`'${slug}'`);
  });

  it("PART 1 lists every draft and says what will happen to it", async () => {
    const rows = await root(part(PUBLISH, 1).replace(/^1: PREVIEW[^\n]*\n(--[^\n]*\n)*/, ""));
    expect(rows.length).toBe(19);
    expect(rows.filter((r) => r.result === "will be published")).toHaveLength(17);
    expect(rows.find((r) => r.slug === "my-own-extra-course").result).toMatch(/^LEFT ALONE: not one of the website/);
    expect(rows.find((r) => r.slug === EMPTY).result).toBe("LEFT ALONE: no lessons yet");
  });

  it("PART 2 publishes the written courses that have lessons and nothing else, and the website gains no card", async () => {
    const rows = await root(part(PUBLISH, 2).replace(/^2: PUBLISH[^\n]*\n(--[^\n]*\n)*/, ""));
    expect(rows.map((r) => r.slug).sort()).toEqual([...READY].sort());
    expect(rows.every((r) => r.status === "published" && r.published_at)).toBe(true);
    const left = await root(`select status::text s from courses where slug in ('my-own-extra-course', $1)`, [EMPTY]);
    expect(left.map((r) => r.s)).toEqual(["draft", "draft"]);
    // The website adds a dashboard course as a card only when its address is not already a written page: all 18 are written pages.
    const feed = (await q(null, `select slug from site_courses()`)).map((r) => r.slug as string);
    expect(feed.filter((s) => !WRITTEN.includes(s))).toEqual([]);
    expect((await root(`select distinct review_status from courses where status='published'`)).map((r) => r.review_status)).toEqual(["approved"]);
  });

  it("PART 2 run again changes nothing", async () => {
    expect(await root(part(PUBLISH, 2).replace(/^2: PUBLISH[^\n]*\n(--[^\n]*\n)*/, ""))).toEqual([]);
  });

  it("PART 3 reports the published count and 0 extra cards", async () => {
    const rows = await root(part(PUBLISH, 3).replace(/^3: CHECK[^\n]*\n(--[^\n]*\n)*/, ""));
    expect(rows.map((r) => [r.what.replace(/ \(expect.*$/, ""), r.value])).toEqual([
      ["published, same as a written website course", "17"],
      ["would show on the website as an EXTRA card", "0"],
    ]);
  });

  it("PART 4 is commented out in full, and does take the courses back to drafts when the dashes are removed on purpose", async () => {
    const tail = part(PUBLISH, 4);
    expect(live(tail)).toEqual([]);
    const rows = await root(uncomment(tail));
    expect(rows).toHaveLength(17);
    expect((await root(`select count(*)::int n from courses where status='published'`))[0].n).toBe(0);
  });

  it("runs as one whole paste without a syntax error, and the last parts of the file never run anything", async () => {
    await db.exec(PUBLISH);
    expect((await root(`select count(*)::int n from courses where status='published'`))[0].n).toBe(17);
  });
});

describe("remove-zz-test-course-batch.sql", () => {
  let course: string, otherCourse: string, batch: string, keptBatch: string, realBatch: string;

  beforeAll(async () => {
    course = await draft("zz-test-course", "ZZ Test Course", ["A lesson"]);
    otherCourse = await draft("a-real-course", "Quran for kids", ["A lesson"]);
    const save = async (name: string) => (await q(admin, `select save_batch($1,null,$2) id`, [house, name]))[0].id as string;
    batch = await save("ZZ Test Batch (delete me)");
    realBatch = await save("Evening Tajweed");
    await root(`update courses set status='published' where id=$1`, [course]);
    keptBatch = batch; // the test batch is the one a fee is pointed at in the PART 3 test
  });

  it("PART 1 lists the test course and the test batch and nothing real", async () => {
    const rows = await root(part(REMOVE, 1).replace(/^1: PREVIEW[^\n]*\n(--[^\n]*\n)*/, ""));
    expect(rows.map((r) => `${r.kind}:${r.name}`).sort()).toEqual(["batch:ZZ Test Batch (delete me)", "course:ZZ Test Course"]);
    expect(rows.every((r) => !/real|Evening|Quran for kids/i.test(r.name))).toBe(true);
  });

  it("PART 2 hides only the test course", async () => {
    const rows = await root(part(REMOVE, 2).replace(/^2: REMOVE[^\n]*\n(--[^\n]*\n)*/, ""));
    expect(rows.map((r) => r.title)).toEqual(["ZZ Test Course"]);
    const c = await root(`select title, status::text s, deleted_at from courses where id in ($1,$2) order by title`, [course, otherCourse]);
    expect(c[0]).toMatchObject({ title: "Quran for kids", s: "draft", deleted_at: null });
    expect(c[1].s).toBe("archived");
    expect(c[1].deleted_at).not.toBeNull();
    expect((await q(null, `select slug from site_courses()`)).map((r) => r.slug)).not.toContain("zz-test-course");
  });

  it("PART 3 refuses a batch that a fee points at, then deletes it once nothing points at it", async () => {
    await root(
      `insert into student_fees (academy_id, charge_id, student_id, batch_id, title, amount_paisa, due_on) values ($1, gen_random_uuid(), $2, $3, 'Test fee', 5000, current_date)`,
      [house, student, keptBatch],
    );
    const sql = part(REMOVE, 3).replace(/^3: REMOVE[^\n]*\n(--[^\n]*\n)*/, "");
    expect(await root(sql)).toEqual([]);
    expect((await root(`select count(*)::int n from academy_batches where id=$1`, [keptBatch]))[0].n).toBe(1);
    await root(`delete from student_fees where batch_id=$1`, [keptBatch]);
    expect((await root(sql)).map((r) => r.name)).toEqual(["ZZ Test Batch (delete me)"]);
    expect((await root(`select name from academy_batches where id=$1`, [realBatch]))[0].name).toBe("Evening Tajweed");
  });

  it("PART 4 finds nothing left, and PART 5 is commented out in full", async () => {
    expect(await root(part(REMOVE, 4).replace(/^4: CHECK[^\n]*\n(--[^\n]*\n)*/, ""))).toEqual([]);
    expect(live(part(REMOVE, 5))).toEqual([]);
  });

  it("runs as one whole paste without a syntax error", async () => {
    await db.exec(REMOVE);
  });
});
