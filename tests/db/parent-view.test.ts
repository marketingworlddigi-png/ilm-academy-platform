import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

let db: Db;
let owner: string, studentsHelper: string, classesHelper: string, otherOwner: string;
let s1: string, s2: string, s3: string, o1: string, p1: string, p2: string, p3: string, stranger: string;
let academy: string, other: string, batch: string, link1: string, code1: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const plan = (code: string, academyId = academy) => su(`update academy_subscriptions set plan_id = (select id from academy_plans where code=$2) where academy_id=$1`, [academyId, code]);
const mint = async (user: string | null, student: string, relation = "guardian", academyId = academy) =>
  (await q(user, `select create_parent_link($1,$2,$3) r`, [academyId, student, relation]))[0].r as { id: string; code: string; expires_at: string };
const claim = async (user: string | null, code: string) => (await q(user, `select claim_parent_link($1) r`, [code]))[0].r as string | null;

beforeAll(async () => {
  db = await createDb();
  [owner, studentsHelper, classesHelper, otherOwner, s1, s2, s3, o1, p1, p2, p3, stranger] = await Promise.all(
    ["owner", "studentsHelper", "classesHelper", "otherOwner", "s1", "s2", "s3", "o1", "p1", "p2", "p3", "stranger"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Parent Academy','parent-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Academy','other-academy') r`))[0].r;
  await db.exec(`update academies set status='active' where slug in ('parent-academy','other-academy')`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values
       ($1,$2,'academy_admin',array['students']), ($1,$3,'academy_admin',array['classes']),
       ($1,$4,'student',null), ($1,$5,'student',null), ($1,$6,'student',null), ($7,$8,'student',null)`,
    [academy, studentsHelper, classesHelper, s1, s2, s3, other, o1],
  );
  batch = (await su(`insert into academy_batches (academy_id,name) values ($1,'Evening') returning id`, [academy]))[0].id;
  await su(`insert into batch_students (batch_id,student_id,academy_id) values ($1,$2,$3), ($1,$4,$3)`, [batch, s1, academy, s2]);
});

describe("the plan", () => {
  it("includes the parent view on Growth and Scale, not Starter", async () => {
    const rows = await su(`select code, parent_view from academy_plans order by code`);
    expect(Object.fromEntries(rows.map((r) => [r.code, r.parent_view]))).toMatchObject({ starter: false, growth: true, scale: true });
  });

  it("refuses a code on Starter, with a sentence about upgrading", async () => {
    await plan("starter");
    expect(await failure(owner, `select create_parent_link($1,$2,'father')`, [academy, s1])).toMatch(/does not include the parent view/);
    await plan("growth");
  });
});

describe("making a code", () => {
  it("is open to the owner and a students helper, and to nobody else", async () => {
    const a = await mint(owner, s1, "father");
    expect(a.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    const b = await mint(studentsHelper, s2, "mother");
    expect(b.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    for (const u of [classesHelper, s1, p1, otherOwner, stranger]) {
      expect(await failure(u, `select create_parent_link($1,$2,'father')`, [academy, s1]), String(u)).toMatch(/Not allowed/);
    }
    expect(await failure(null, `select create_parent_link($1,$2,'father')`, [academy, s1])).toMatch(/permission denied/);
  });

  it("only for an active student of that academy, with a relation from the list", async () => {
    expect(await failure(owner, `select create_parent_link($1,$2,'father')`, [academy, o1])).toMatch(/not an active student/);
    expect(await failure(owner, `select create_parent_link($1,$2,'father')`, [academy, stranger])).toMatch(/not an active student/);
    expect(await failure(owner, `select create_parent_link($1,$2,'uncle')`, [academy, s1])).toMatch(/father, mother or guardian/);
  });

  it("gives every code a different value and lapses it after 14 days", async () => {
    const codes = new Set<string>();
    for (let i = 0; i < 3; i++) codes.add((await mint(owner, s3)).code);
    expect(codes.size).toBe(3);
    const row = (await su(`select expires_at - created_at as span from parent_links limit 1`))[0];
    expect(String(row.span.days ?? row.span)).toMatch(/14/);
    await su(`delete from parent_links where student_id=$1`, [s3]);
  });

  it("allows at most four live links per student", async () => {
    await su(`delete from parent_links where student_id=$1`, [s2]);
    for (let i = 0; i < 4; i++) await mint(owner, s2);
    expect(await failure(owner, `select create_parent_link($1,$2,'guardian')`, [academy, s2])).toMatch(/up to 4/);
    // a lapsed code does not count against the limit
    await su(`update parent_links set expires_at = now() - interval '1 day' where student_id=$1 and id = (select id from parent_links where student_id=$1 limit 1)`, [s2]);
    expect(await mint(owner, s2)).toBeTruthy();
    await su(`delete from parent_links where student_id=$1`, [s2]);
  });
});

describe("claiming a code", () => {
  it("links the signed-in parent, once", async () => {
    await su(`delete from parent_links where student_id=$1`, [s1]);
    const m = await mint(owner, s1, "father");
    code1 = m.code;
    link1 = m.id;
    // a code is read in any case, with a hyphen or spaces
    expect(await claim(p1, `${code1.slice(0, 4).toLowerCase()}-${code1.slice(4)} `)).toBe(link1);
    const row = (await su(`select status, parent_id from parent_links where id=$1`, [link1]))[0];
    expect(row).toMatchObject({ status: "active", parent_id: p1 });
    // the same code cannot be used again, by the same parent or another
    expect(await claim(p2, code1)).toBeNull();
    expect(await claim(p1, code1)).toBeNull();
  });

  it("answers null to a wrong code and stops after eight misses in an hour", async () => {
    for (let i = 0; i < 8; i++) expect(await claim(p3, "AAAAAAAA")).toBeNull();
    expect(await failure(p3, `select claim_parent_link('AAAAAAAA')`)).toMatch(/Too many wrong codes/);
    // even a good code is held back while locked out
    const m = await mint(owner, s1, "mother");
    expect(await failure(p3, `select claim_parent_link($1)`, [m.code])).toMatch(/Too many wrong codes/);
    // an hour later the counter is clear
    await su(`update parent_claim_attempts set at = now() - interval '2 hours' where user_id=$1`, [p3]);
    expect(await claim(p3, m.code)).toBe(m.id);
    await q(p3, `select revoke_parent_link($1)`, [m.id]);
  });

  it("refuses a lapsed code, a student linking themselves, and a duplicate link", async () => {
    const lapsed = await mint(owner, s1);
    await su(`update parent_links set expires_at = now() - interval '1 minute' where id=$1`, [lapsed.id]);
    expect(await claim(p2, lapsed.code)).toBeNull();
    const own = await mint(owner, s1);
    expect(await failure(s1, `select claim_parent_link($1)`, [own.code])).toMatch(/cannot link your own account/);
    expect(await failure(p1, `select claim_parent_link($1)`, [own.code])).toMatch(/already linked/);
    await su(`delete from parent_claim_attempts`);
  });

  it("is refused when the plan no longer includes it", async () => {
    const m = await mint(owner, s1, "guardian");
    await plan("starter");
    expect(await claim(p2, m.code)).toBeNull();
    await plan("growth");
    expect(await claim(p2, m.code)).toBe(m.id);
    await q(p2, `select revoke_parent_link($1)`, [m.id]);
    await su(`delete from parent_claim_attempts`);
  });

  it("needs a signed-in account", async () => {
    expect(await failure(null, `select claim_parent_link('ABCDEFGH')`)).toMatch(/permission denied/);
  });
});

describe("what a parent sees", () => {
  let term: string;

  beforeAll(async () => {
    // attendance: one held class, present for s1; one held class, absent for s1
    for (const [i, status] of [["1", "present"], ["2", "absent"]] as const) {
      const sid = (await su(`insert into class_sessions (academy_id,batch_id,title,starts_at,ends_at,status) values ($1,$2,$3,now() - interval '${i} day',now() - interval '${i} day' + interval '1 hour','held') returning id`, [academy, batch, `Class ${i}`]))[0].id;
      await su(`insert into class_attendance (session_id,student_id,batch_id,academy_id,status) values ($1,$2,$3,$4,$5)`, [sid, s1, batch, academy, status]);
      await su(`insert into class_attendance (session_id,student_id,batch_id,academy_id,status) values ($1,$2,$3,$4,'present')`, [sid, s2, batch, academy]);
    }
    // a fee for s1 and one for s2
    await q(owner, `select create_fees(p_academy=>$1,p_title=>'Tuition',p_amount_paisa=>150000,p_due_on=>(current_date + 10),p_students=>array[$2]::uuid[])`, [academy, s1]);
    await q(owner, `select create_fees(p_academy=>$1,p_title=>'Private fee',p_amount_paisa=>990000,p_due_on=>(current_date + 10),p_students=>array[$2]::uuid[])`, [academy, s2]);
    // a published report card for s1, and a draft term with marks for s1
    term = (await q(owner, `select save_report_term($1,null,'Term 1','2026-01-05','2026-03-31',40) r`, [academy]))[0].r;
    const test = (await q(owner, `select save_assessment($1,null,'Quran','Final',100,'2026-03-20',null) r`, [term]))[0].r;
    await q(owner, `select save_marks($1,$2::jsonb)`, [test, JSON.stringify([{ student_id: s1, marks: 88 }, { student_id: s2, marks: 51 }])]);
    await q(owner, `select set_report_term_published($1,true)`, [term]);
    link1 = (await su(`select id from parent_links where student_id=$1 and parent_id=$2 and status='active'`, [s1, p1]))[0].id;
  });

  it("lists only their own children", async () => {
    const mine = await q(p1, `select * from my_children()`);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ link_id: link1, student_id: s1, academy_slug: "parent-academy", relation: "father", available: true });
    expect(await q(p2, `select * from my_children()`)).toHaveLength(0);
    expect(await q(stranger, `select * from my_children()`)).toHaveLength(0);
  });

  it("shows the child's attendance, fees and published report card", async () => {
    const att = await q(p1, `select * from parent_child_attendance($1)`, [link1]);
    expect(att).toHaveLength(1);
    expect(att[0]).toMatchObject({ batch_name: "Evening", held: 2, present: 1, absent: 1, percent: 50 });
    const fees = await q(p1, `select * from parent_child_fees($1)`, [link1]);
    expect(fees.map((f) => f.title)).toEqual(["Tuition"]);
    expect(Number(fees[0].balance_paisa)).toBe(150000);
    const cards = (await q(p1, `select parent_child_report_cards($1) r`, [link1]))[0].r as any[];
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ student_id: s1, term_id: term });
    expect(Number(cards[0].marks_total)).toBe(88);
  });

  it("does not show a draft term", async () => {
    await q(owner, `select set_report_term_published($1,false)`, [term]);
    expect((await q(p1, `select parent_child_report_cards($1) r`, [link1]))[0].r).toEqual([]);
    await q(owner, `select set_report_term_published($1,true)`, [term]);
  });

  it("will not open another parent's link, or a link that is not theirs", async () => {
    expect(await q(p2, `select * from parent_child_attendance($1)`, [link1])).toHaveLength(0);
    expect(await q(p2, `select * from parent_child_fees($1)`, [link1])).toHaveLength(0);
    expect((await q(p2, `select parent_child_report_cards($1) r`, [link1]))[0].r).toEqual([]);
    expect(await q(p1, `select * from parent_child_fees($1)`, ["00000000-0000-0000-0000-000000000000"])).toHaveLength(0);
    expect(await failure(null, `select * from parent_child_fees($1)`, [link1])).toMatch(/permission denied/);
  });

  it("stops when the plan drops it, the student is suspended, or the link is ended", async () => {
    await plan("starter");
    expect(await q(p1, `select * from parent_child_fees($1)`, [link1])).toHaveLength(0);
    expect((await q(p1, `select * from my_children()`))[0].available).toBe(false);
    await plan("growth");
    expect(await q(p1, `select * from parent_child_fees($1)`, [link1])).toHaveLength(1);

    await su(`update memberships set status='suspended' where academy_id=$1 and user_id=$2`, [academy, s1]);
    expect(await q(p1, `select * from parent_child_fees($1)`, [link1])).toHaveLength(0);
    expect((await q(p1, `select * from my_children()`))[0].available).toBe(false);
    await su(`update memberships set status='active' where academy_id=$1 and user_id=$2`, [academy, s1]);
    expect(await q(p1, `select * from parent_child_fees($1)`, [link1])).toHaveLength(1);

    await su(`update academies set status='suspended' where id=$1`, [academy]).catch(() => null);
    await su(`update academies set status='active' where id=$1`, [academy]);
  });
});

describe("the academy's list, and ending a link", () => {
  it("shows codes to the academy only, never to a parent", async () => {
    const m = await mint(owner, s3, "father");
    const list = await q(studentsHelper, `select * from parent_link_list($1)`, [academy]);
    expect(list.find((r) => r.link_id === m.id)).toMatchObject({ status: "pending", code: m.code, student_name: "s3" });
    expect(list.find((r) => r.status === "active")).toMatchObject({ parent_name: "p1", code: null });
    for (const u of [classesHelper, s1, p1, otherOwner]) expect(await failure(u, `select * from parent_link_list($1)`, [academy]), String(u)).toMatch(/Not allowed/);
    // a parent cannot read the table directly
    expect(await failure(p1, `select * from parent_links`)).toBeNull();
    expect(await q(p1, `select * from parent_links`)).toHaveLength(0);
    expect((await q(owner, `select * from parent_links`)).length).toBeGreaterThan(0);
    expect(await q(otherOwner, `select * from parent_links`)).toHaveLength(0);
    expect(await failure(p1, `insert into parent_links (academy_id,student_id,code) values ('${academy}','${s1}','ABCDEFGH')`)).toMatch(/permission denied/);
    expect(await failure(p1, `update parent_links set status='active', parent_id='${p1}'`)).toMatch(/permission denied/);
  });

  it("marks a code as expired once it has lapsed", async () => {
    const m = await mint(owner, s3);
    await su(`update parent_links set expires_at = now() - interval '1 hour' where id=$1`, [m.id]);
    const row = (await q(owner, `select * from parent_link_list($1)`, [academy])).find((r) => r.link_id === m.id);
    expect(row).toMatchObject({ status: "expired", code: null });
  });

  it("lets staff or the parent end a link, and nobody else", async () => {
    const m = await mint(owner, s2, "guardian");
    expect(await claim(p2, m.code)).toBe(m.id);
    expect(await failure(p3, `select revoke_parent_link($1)`, [m.id])).toMatch(/Not allowed/);
    expect(await failure(classesHelper, `select revoke_parent_link($1)`, [m.id])).toMatch(/Not allowed/);
    expect(await failure(otherOwner, `select revoke_parent_link($1)`, [m.id])).toMatch(/Not allowed/);
    expect(await q(p2, `select * from parent_child_fees($1)`, [m.id])).toHaveLength(1);
    await q(studentsHelper, `select revoke_parent_link($1)`, [m.id]);
    expect(await q(p2, `select * from parent_child_fees($1)`, [m.id])).toHaveLength(0);
    expect(await failure(owner, `select revoke_parent_link($1)`, [m.id])).toMatch(/not found/);

    const n = await mint(owner, s2, "mother");
    expect(await claim(p3, n.code)).toBe(n.id);
    await q(p3, `select revoke_parent_link($1)`, [n.id]);
    expect(await q(p3, `select * from my_children()`)).toHaveLength(0);
    await su(`delete from parent_claim_attempts`);
  });

  it("withdraws a code nobody has used yet", async () => {
    const m = await mint(owner, s3);
    await q(owner, `select revoke_parent_link($1)`, [m.id]);
    expect(await claim(p2, m.code)).toBeNull();
    await su(`delete from parent_claim_attempts`);
  });

  it("writes an audit trail", async () => {
    const actions = (await su(`select distinct action from audit_logs where action like 'parent.%' order by 1`)).map((r) => r.action);
    expect(actions).toEqual(["parent.code_created", "parent.link_ended", "parent.linked"]);
  });

  it("removes links when the student is deleted", async () => {
    const u = await newUser(db, "temp");
    await su(`insert into memberships (academy_id,user_id,role) values ($1,$2,'student')`, [academy, u]);
    const m = await mint(owner, u);
    await su(`delete from auth.users where id=$1`, [u]);
    expect(await su(`select 1 from parent_links where id=$1`, [m.id])).toHaveLength(0);
  });
});

describe("the check query in docs/DATABASE_MIGRATIONS.md", () => {
  it("returns 1 | 2 | 1 | 1", async () => {
    const r = (await su(`select
      (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'academy_plans' and column_name = 'parent_view') as m39_plan_flag,
      (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('parent_links', 'parent_claim_attempts')) as m39_tables,
      (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'claim_parent_link') as m39_claim,
      (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'parent_child_report_cards') as m39_cards`))[0];
    expect([Number(r.m39_plan_flag), Number(r.m39_tables), Number(r.m39_claim), Number(r.m39_cards)]).toEqual([1, 2, 1, 1]);
  });
});
