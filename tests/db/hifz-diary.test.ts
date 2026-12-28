import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

let db: Db;
let owner: string, classesHelper: string, studentsHelper: string, otherOwner: string;
let s1: string, s2: string, s3: string, o1: string, p1: string, stranger: string;
let academy: string, other: string, link: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];

const today = async () => (await su(`select to_char((now() at time zone 'Asia/Karachi')::date, 'YYYY-MM-DD') d`))[0].d as string;
const daysAgo = async (n: number) => (await su(`select to_char((now() at time zone 'Asia/Karachi')::date - $1::int, 'YYYY-MM-DD') d`, [n]))[0].d as string;
const save = async (user: string | null, student: string, date: string, kind: string, portion = "Surah Al-Baqarah 1 to 20", extra: { lines?: number | null; quality?: string; mistakes?: number | null; note?: string | null } = {}, academyId = academy) =>
  (await q(user, `select save_hifz_entry($1,$2,$3::date,$4,$5,$6,$7,$8,$9) r`, [academyId, student, date, kind, portion, extra.lines ?? null, extra.quality ?? "good", extra.mistakes ?? null, extra.note ?? null]))[0].r as string;

beforeAll(async () => {
  db = await createDb();
  [owner, classesHelper, studentsHelper, otherOwner, s1, s2, s3, o1, p1, stranger] = await Promise.all(
    ["owner", "classesHelper", "studentsHelper", "otherOwner", "s1", "s2", "s3", "o1", "p1", "stranger"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Hifz Academy','hifz-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Hifz','other-hifz') r`))[0].r;
  await db.exec(`update academies set status='active' where slug in ('hifz-academy','other-hifz')`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values
       ($1,$2,'academy_admin',array['classes']), ($1,$3,'academy_admin',array['students']),
       ($1,$4,'student',null), ($1,$5,'student',null), ($1,$6,'student',null), ($7,$8,'student',null)`,
    [academy, classesHelper, studentsHelper, s1, s2, s3, other, o1],
  );
  await db.query(`update memberships set status='suspended' where academy_id=$1 and user_id=$2`, [academy, s3]);
});

describe("saving an entry", () => {
  it("is open to the owner and a classes helper, and to nobody else", async () => {
    const d = await today();
    expect(await save(owner, s1, d, "sabaq")).toMatch(/^[0-9a-f-]{36}$/);
    expect(await save(classesHelper, s1, d, "sabqi", "Para 2")).toMatch(/^[0-9a-f-]{36}$/);
    for (const u of [studentsHelper, s1, p1, otherOwner, stranger]) {
      expect(await failure(u, `select save_hifz_entry($1,$2,$3::date,'sabaq','x')`, [academy, s1, d]), String(u)).toMatch(/Not allowed/);
    }
    expect(await failure(null, `select save_hifz_entry($1,$2,$3::date,'sabaq','x')`, [academy, s1, d])).toMatch(/permission denied/);
  });

  it("only for an active student of that academy", async () => {
    const d = await today();
    expect(await failure(owner, `select save_hifz_entry($1,$2,$3::date,'sabaq','x')`, [academy, o1, d])).toMatch(/not an active student/);
    expect(await failure(owner, `select save_hifz_entry($1,$2,$3::date,'sabaq','x')`, [academy, stranger, d])).toMatch(/not an active student/);
    expect(await failure(owner, `select save_hifz_entry($1,$2,$3::date,'sabaq','x')`, [academy, s3, d])).toMatch(/not an active student/);
  });

  it("checks every field and says what to fix", async () => {
    const d = await today();
    const bad = (sql: string) => failure(owner, `select save_hifz_entry($1,$2,$3::date,${sql})`, [academy, s2, d]);
    expect(await bad(`'tilawat','x'`)).toMatch(/sabaq, sabqi or manzil/);
    expect(await bad(`'sabaq','   '`)).toMatch(/Write what was recited/);
    expect(await bad(`'sabaq','${"x".repeat(121)}'`)).toMatch(/Write what was recited/);
    expect(await bad(`'sabaq','x',-1`)).toMatch(/Lines must be/);
    expect(await bad(`'sabaq','x',1000`)).toMatch(/Lines must be/);
    expect(await bad(`'sabaq','x',5,'brilliant'`)).toMatch(/how it went/);
    expect(await bad(`'sabaq','x',5,'good',100`)).toMatch(/Mistakes must be/);
    expect(await bad(`'sabaq','x',5,'good',2,'${"n".repeat(301)}'`)).toMatch(/under 300 characters/);
  });

  it("accepts today and the past year, and refuses tomorrow and older", async () => {
    expect(await save(owner, s2, await daysAgo(365), "manzil", "Para 1 to 5")).toBeTruthy();
    const tomorrow = (await su(`select to_char((now() at time zone 'Asia/Karachi')::date + 1, 'YYYY-MM-DD') d`))[0].d;
    expect(await failure(owner, `select save_hifz_entry($1,$2,$3::date,'sabaq','x')`, [academy, s2, tomorrow])).toMatch(/not a day in the future/);
    expect(await failure(owner, `select save_hifz_entry($1,$2,$3::date,'sabaq','x')`, [academy, s2, await daysAgo(366)])).toMatch(/past year/);
  });

  it("keeps one entry per student, day and kind: saving again replaces it", async () => {
    const d = await daysAgo(2);
    const a = await save(owner, s2, d, "sabaq", "Surah Yaseen 1 to 10", { lines: 8, quality: "weak", mistakes: 6, note: "Slow on the last verse" });
    const b = await save(owner, s2, d, "sabaq", "Surah Yaseen 1 to 12", { lines: 10, quality: "excellent", mistakes: 0 });
    expect(b).toBe(a);
    const rows = await su(`select portion, lines, quality, mistakes, note from hifz_entries where student_id=$1 and entry_date=$2::date and kind='sabaq'`, [s2, d]);
    expect(rows).toEqual([{ portion: "Surah Yaseen 1 to 12", lines: 10, quality: "excellent", mistakes: 0, note: null }]);
  });

  it("trims the text it keeps", async () => {
    const d = await daysAgo(3);
    await save(owner, s2, d, "sabqi", "   Para 29   ", { note: "   " });
    const r = (await su(`select portion, note from hifz_entries where student_id=$1 and entry_date=$2::date and kind='sabqi'`, [s2, d]))[0];
    expect(r).toEqual({ portion: "Para 29", note: null });
  });
});

describe("reading the diary", () => {
  it("gives staff a student's entries, newest first, sabaq before sabqi before manzil", async () => {
    const d = await today();
    await save(owner, s1, d, "manzil", "Para 30");
    const rows = await q(classesHelper, `select entry_date::text d, kind from hifz_diary($1,$2)`, [academy, s1]);
    const todays = rows.filter((r) => r.d === d).map((r) => r.kind);
    expect(todays).toEqual(["sabaq", "sabqi", "manzil"]);
  });

  it("refuses the diary to anyone without the classes scope", async () => {
    for (const u of [studentsHelper, s1, p1, otherOwner]) {
      expect(await failure(u, `select * from hifz_diary($1,$2)`, [academy, s1]), String(u)).toMatch(/Not allowed/);
      expect(await failure(u, `select * from hifz_overview($1)`, [academy]), String(u)).toMatch(/Not allowed/);
    }
  });

  it("shows a student only their own diary, and nobody else's", async () => {
    const mine = await q(s1, `select kind from my_hifz($1)`, [academy]);
    expect(mine.length).toBe(3);
    expect(await q(s2, `select * from my_hifz($1) where portion = 'Para 30'`, [academy])).toHaveLength(0);
    expect(await q(stranger, `select * from my_hifz($1)`, [academy])).toHaveLength(0);
    expect(await q(o1, `select * from my_hifz($1)`, [academy])).toHaveLength(0);
    expect(await failure(null, `select * from my_hifz($1)`, [academy])).toMatch(/permission denied/);
  });

  it("stops a suspended student reading their diary", async () => {
    await su(`insert into hifz_entries (academy_id, student_id, entry_date, kind, portion) values ($1,$2,current_date,'sabaq','Para 1')`, [academy, s3]);
    expect(await q(s3, `select * from my_hifz($1)`, [academy])).toHaveLength(0);
    await su(`delete from hifz_entries where student_id=$1`, [s3]);
  });

  it("limits the rows it returns", async () => {
    expect((await q(owner, `select * from hifz_diary($1,$2,1)`, [academy, s1])).length).toBe(1);
    expect((await q(owner, `select * from hifz_diary($1,$2,0)`, [academy, s1])).length).toBe(1);
    expect((await q(s1, `select * from my_hifz($1,2)`, [academy])).length).toBe(2);
  });

  it("lists every active student in the overview, with the last 30 days counted", async () => {
    await save(owner, s1, await daysAgo(40), "sabaq", "Old", { lines: 50 });
    await save(owner, s1, await daysAgo(1), "sabaq", "Recent", { lines: 7, quality: "weak" });
    const rows = await q(owner, `select student_id, days_30, sabaq_lines_30, weak_30, last_sabaq_on::text l from hifz_overview($1) order by full_name`, [academy]);
    const byId = Object.fromEntries(rows.map((r) => [r.student_id, r]));
    expect(Object.keys(byId).sort()).toEqual([s1, s2].sort()); // the suspended student and the other academy's student are not listed
    expect(byId[s1].days_30).toBe(2); // today (three entries, one day) and yesterday; the entry 40 days ago is outside the window
    expect(byId[s1].sabaq_lines_30).toBe(7);
    expect(byId[s1].weak_30).toBe(1);
    expect(byId[s1].l).toBe(await today());
    expect(byId[s2].days_30).toBeGreaterThanOrEqual(2);
  });
});

describe("direct table access", () => {
  it("lets only the academy's classes staff read the table", async () => {
    expect((await q(classesHelper, `select count(*)::int n from hifz_entries`))[0].n).toBeGreaterThan(0);
    for (const u of [studentsHelper, s1, p1, otherOwner, stranger]) {
      expect((await q(u, `select count(*)::int n from hifz_entries where academy_id=$1`, [academy]))[0].n, String(u)).toBe(0);
    }
  });

  it("allows no write from a client", async () => {
    for (const u of [owner, classesHelper, s1]) {
      expect(await failure(u, `insert into hifz_entries (academy_id, student_id, entry_date, kind, portion) values ($1,$2,current_date,'sabaq','x')`, [academy, s2]), String(u)).toMatch(/permission denied/);
      expect(await failure(u, `update hifz_entries set portion='x'`), String(u)).toMatch(/permission denied/);
      expect(await failure(u, `delete from hifz_entries`), String(u)).toMatch(/permission denied/);
    }
  });
});

describe("deleting an entry", () => {
  it("is open to classes staff only", async () => {
    const id = await save(owner, s2, await daysAgo(10), "manzil", "Para 12");
    for (const u of [studentsHelper, s2, otherOwner, stranger]) {
      expect(await failure(u, `select delete_hifz_entry($1)`, [id]), String(u)).toMatch(/Not allowed/);
    }
    await q(classesHelper, `select delete_hifz_entry($1)`, [id]);
    expect(await su(`select 1 from hifz_entries where id=$1`, [id])).toHaveLength(0);
    expect(await failure(owner, `select delete_hifz_entry($1)`, [id])).toMatch(/not found/);
  });
});

describe("the parent view", () => {
  const plan = (code: string) => su(`update academy_subscriptions set plan_id = (select id from academy_plans where code=$2) where academy_id=$1`, [academy, code]);
  const mint = async (student: string) => (await q(owner, `select create_parent_link($1,$2,'father') r`, [academy, student]))[0].r as { id: string; code: string };

  beforeAll(async () => {
    await plan("growth");
    const m = await mint(s1);
    link = m.id;
    await q(p1, `select claim_parent_link($1)`, [m.code]);
  });

  it("lets a linked parent read their child's diary and no one else's", async () => {
    const rows = await q(p1, `select kind, portion from parent_child_hifz($1)`, [link]);
    expect(rows.length).toBeGreaterThanOrEqual(3);
    const mine = await q(s1, `select count(*)::int n from my_hifz($1)`, [academy]);
    expect(rows.length).toBe(mine[0].n);
    expect(await q(stranger, `select * from parent_child_hifz($1)`, [link])).toHaveLength(0);
    expect(await q(s1, `select * from parent_child_hifz($1)`, [link])).toHaveLength(0);
    expect(await failure(null, `select * from parent_child_hifz($1)`, [link])).toMatch(/permission denied/);
  });

  it("shows nothing once the plan drops the parent view, and again when it returns", async () => {
    await plan("starter");
    expect(await q(p1, `select * from parent_child_hifz($1)`, [link])).toHaveLength(0);
    await plan("growth");
    expect((await q(p1, `select * from parent_child_hifz($1)`, [link])).length).toBeGreaterThan(0);
  });

  it("shows nothing once the link is ended", async () => {
    await q(p1, `select revoke_parent_link($1)`, [link]);
    expect(await q(p1, `select * from parent_child_hifz($1)`, [link])).toHaveLength(0);
  });
});

describe("cleanup", () => {
  it("removes a student's diary with the student", async () => {
    const u = await newUser(db, "leaver");
    await su(`insert into memberships (academy_id,user_id,role) values ($1,$2,'student')`, [academy, u]);
    await save(owner, u, await today(), "sabaq", "Para 1");
    await su(`delete from auth.users where id=$1`, [u]);
    expect(await su(`select 1 from hifz_entries where student_id=$1`, [u])).toHaveLength(0);
  });

  it("removes the diary with the academy", async () => {
    const o = await newUser(db, "tmpowner"), st = await newUser(db, "tmpstudent");
    const a = (await q(o, `select register_academy('Temp Hifz','temp-hifz') r`))[0].r;
    await su(`update academies set status='active' where id=$1`, [a]);
    await su(`insert into memberships (academy_id,user_id,role) values ($1,$2,'student')`, [a, st]);
    await save(o, st, await today(), "sabaq", "Para 1", {}, a);
    await su(`delete from academies where id=$1`, [a]);
    expect(await su(`select 1 from hifz_entries where academy_id=$1`, [a])).toHaveLength(0);
  });
});

describe("the check query in docs/DATABASE_MIGRATIONS.md", () => {
  it("returns 1 | 6", async () => {
    const r = (await su(`select
      (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'hifz_entries') as m40_table,
      (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
         and p.proname in ('save_hifz_entry', 'delete_hifz_entry', 'hifz_overview', 'hifz_diary', 'my_hifz', 'parent_child_hifz')) as m40_functions`))[0];
    expect([Number(r.m40_table), Number(r.m40_functions)]).toEqual([1, 6]);
  });
});
