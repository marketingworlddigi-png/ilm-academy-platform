import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

/**
 * Migration 52: the public website reads the owner's own published courses through site_courses(), and the owner keeps the
 * website-only details in courses.site_page. Run on the real schema, as a signed-out visitor and as signed-in users, so the grants,
 * the row-level security and the check on the column are part of what is proved.
 */
const OPS = readFileSync(join(process.cwd(), "supabase", "ops", "create-house-academy.sql"), "utf8");

let db: Db;
let admin: string, partnerOwner: string, stranger: string;
let house: string, partner: string;
const id: Record<string, string> = {};

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const root = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const failure = async (sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await db.query(sql, params); return null; } catch (e) { return (e as Error).message; }
};
const feed = async (user: string | null = null) => q(user, `select * from site_courses()`);
const slugs = async (user: string | null = null) => (await feed(user)).map((r) => r.slug as string);

/** Adds a course with the given lessons to an academy, as that academy's owner, then returns its id. */
const add = async (owner: string, academy: string, slug: string, title: string, lessons: string[]) =>
  (await q(owner, `select create_course_from_outline($1,$2,$3,$4,$5::jsonb) id`, [academy, title, slug, `${title} summary`, JSON.stringify([{ title: "Basics", lessons }])]))[0].id as string;

beforeAll(async () => {
  db = await createDb();
  [admin, partnerOwner, stranger] = await Promise.all(["admin", "partner owner", "stranger"].map((n) => newUser(db, n)));
  const adminEmail = (await root(`select email from auth.users where id=$1`, [admin]))[0].email;
  await db.exec(OPS.split("PUT-YOUR-EMAIL-HERE").join(adminEmail));
  house = (await root(`select id from academies where slug='al-hikma-quran-academy'`))[0].id;

  partner = (await q(partnerOwner, `select register_academy('Noor Academy','noor-academy') id`))[0].id;
  await root(`update academies set status='active' where id=$1`, [partner]);
  await root(`update academy_subscriptions set plan_id=(select id from academy_plans where code='scale') where academy_id=$1`, [partner]);

  id.b = await add(admin, house, "pub-b", "Course B", ["Only lesson"]);
  id.a = await add(admin, house, "pub-a", "Course A", ["Lesson one", "Lesson two"]);
  id.draft = await add(admin, house, "draft-c", "Course C", ["Draft lesson"]);
  id.arch = await add(admin, house, "arch-d", "Course D", ["Archived lesson"]);
  id.gone = await add(admin, house, "gone-e", "Course E", ["Deleted lesson"]);
  id.partner = await add(partnerOwner, partner, "partner-f", "Course F", ["Partner lesson"]);

  // B was published first, then A: the feed follows publishing order, not alphabet or creation order.
  await root(`update courses set status='published', published_at='2026-01-01T00:00:00Z' where id=$1`, [id.b]);
  await root(`update courses set status='published', published_at='2026-01-02T00:00:00Z', site_page=$2::jsonb where id=$1`, [id.a, JSON.stringify({ ages: "6 and up", faq: [{ q: "Live?", a: "Yes." }] })]);
  await root(`update courses set status='published' where id=$1`, [id.arch]);
  await root(`update courses set status='archived' where id=$1`, [id.arch]);
  await root(`update courses set status='published', deleted_at=now() where id=$1`, [id.gone]);
  await root(`update courses set status='published' where id=$1`, [id.partner]);
});

describe("site_courses(): what the public website may read", () => {
  it("returns only the owner's published, not-deleted courses, in the order they were published", async () => {
    expect(await slugs()).toEqual(["pub-b", "pub-a"]);
  });

  it("never returns a draft, an archived or deleted course, or another academy's course", async () => {
    const got = await slugs();
    for (const s of ["draft-c", "arch-d", "gone-e", "partner-f"]) expect(got, s).not.toContain(s);
  });

  it("gives a signed-out visitor and a signed-in stranger the same answer", async () => {
    expect(await slugs(stranger)).toEqual(await slugs());
    expect(await slugs(partnerOwner)).toEqual(await slugs());
  });

  it("carries the title, summary, website details and the lesson titles in lesson order", async () => {
    const [b, a] = await feed();
    expect(a).toMatchObject({ slug: "pub-a", title: "Course A", summary: "Course A summary", work: ["Lesson one", "Lesson two"] });
    expect(a.site_page).toEqual({ ages: "6 and up", faq: [{ q: "Live?", a: "Yes." }] });
    expect(b).toMatchObject({ slug: "pub-b", work: ["Only lesson"], site_page: null });
    expect(a.published_at).toBeTruthy();
  });

  it("follows the owner: archiving a published course takes it off the website, publishing it again brings it back", async () => {
    await root(`update courses set status='archived' where id=$1`, [id.b]);
    expect(await slugs()).toEqual(["pub-a"]);
    await root(`update courses set status='published' where id=$1`, [id.b]);
    expect(await slugs()).toEqual(["pub-b", "pub-a"]);
  });

  it("returns nothing while the owner's academy is not active, and again once it is", async () => {
    await root(`update academies set status='suspended' where id=$1`, [house]);
    try { expect(await slugs()).toEqual([]); } finally { await root(`update academies set status='active' where id=$1`, [house]); }
    expect(await slugs()).toEqual(["pub-b", "pub-a"]);
  });

  it("returns nothing if the owner's academy is deleted", async () => {
    await root(`update academies set deleted_at=now() where id=$1`, [house]);
    try { expect(await slugs()).toEqual([]); } finally { await root(`update academies set deleted_at=null where id=$1`, [house]); }
    expect(await slugs()).toEqual(["pub-b", "pub-a"]);
  });

  it("does not treat a partner academy as the owner's, even when it is active and has published courses", async () => {
    expect((await root(`select count(*)::int n from courses where academy_id=$1 and status='published'`, [partner]))[0].n).toBe(1);
    expect(await slugs()).not.toContain("partner-f");
  });
});

describe("courses.site_page", () => {
  it("accepts nothing or an object, and refuses a list, a bare value or something over 12000 characters", async () => {
    expect(await failure(`update courses set site_page=null where id=$1`, [id.draft])).toBeNull();
    expect(await failure(`update courses set site_page='{"ages":"8 to 14"}'::jsonb where id=$1`, [id.draft])).toBeNull();
    expect(await failure(`update courses set site_page='[]'::jsonb where id=$1`, [id.draft])).toMatch(/check|violat/i);
    expect(await failure(`update courses set site_page='"text"'::jsonb where id=$1`, [id.draft])).toMatch(/check|violat/i);
    expect(await failure(`update courses set site_page=jsonb_build_object('x', repeat('a', 13000)) where id=$1`, [id.draft])).toMatch(/check|violat/i);
    await root(`update courses set site_page=null where id=$1`, [id.draft]);
  });

  it("can be saved by the academy's owner at any status, and by nobody else", async () => {
    const own = await q(admin, `update courses set site_page=$2::jsonb where id=$1 returning id`, [id.draft, JSON.stringify({ level: "Beginner" })]);
    expect(own).toHaveLength(1);
    expect((await root(`select site_page from courses where id=$1`, [id.draft]))[0].site_page).toEqual({ level: "Beginner" });

    // Other people's updates change no row (row-level security), so the stored page is untouched.
    for (const who of [stranger, partnerOwner]) {
      const r = await q(who, `update courses set site_page='{"level":"Changed"}'::jsonb where id=$1 returning id`, [id.draft]);
      expect(r, "update by someone else").toHaveLength(0);
    }
    expect((await root(`select site_page from courses where id=$1`, [id.draft]))[0].site_page).toEqual({ level: "Beginner" });
  });

  it("does not make a draft readable: a draft's details stay out of the public feed", async () => {
    await root(`update courses set site_page='{"level":"Secret draft"}'::jsonb where id=$1`, [id.draft]);
    expect(JSON.stringify(await feed())).not.toContain("Secret draft");
  });
});
