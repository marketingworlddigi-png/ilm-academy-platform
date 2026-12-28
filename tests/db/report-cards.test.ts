import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

let db: Db;
let owner: string, classesHelper: string, feesHelper: string, teacher: string, otherOwner: string, s1: string, s2: string, s3: string, outsider: string;
let academy: string, other: string, batch: string, term: string, hifz: string, quran: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];

beforeAll(async () => {
  db = await createDb();
  [owner, classesHelper, feesHelper, teacher, otherOwner, s1, s2, s3, outsider] = await Promise.all(
    ["owner", "classesHelper", "feesHelper", "teacher", "otherOwner", "s1", "s2", "s3", "outsider"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Report Academy','report-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Academy','other-academy') r`))[0].r;
  await db.exec(`update academies set status='active' where slug in ('report-academy','other-academy')`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values
       ($1,$2,'academy_admin',array['classes']), ($1,$3,'academy_admin',array['fees']), ($1,$4,'instructor',null),
       ($1,$5,'student',null), ($1,$6,'student',null), ($1,$7,'student',null), ($8,$9,'student',null)`,
    [academy, classesHelper, feesHelper, teacher, s1, s2, s3, other, outsider],
  );
  batch = (await su(`insert into academy_batches (academy_id,name) values ($1,'Evening') returning id`, [academy]))[0].id;
  await su(`insert into batch_students (batch_id,student_id,academy_id) values ($1,$2,$3), ($1,$4,$3)`, [batch, s1, academy, s2]);
});

describe("terms", () => {
  it("are created by the owner and a classes helper, and by nobody else", async () => {
    term = (await q(owner, `select save_report_term($1,null,'Term 1 2026','2026-01-05','2026-03-31',40) r`, [academy]))[0].r;
    expect(term).toMatch(/^[0-9a-f-]{36}$/);
    const second = (await q(classesHelper, `select save_report_term($1,null,'Term 2 2026','2026-04-06','2026-06-30',50) r`, [academy]))[0].r;
    expect(second).toBeTruthy();
    for (const u of [feesHelper, teacher, s1, outsider, otherOwner]) {
      expect(await failure(u, `select save_report_term($1,null,'Sneaky','2026-01-05','2026-03-31',40)`, [academy]), String(u)).toMatch(/Not allowed/);
    }
    expect(await failure(null, `select save_report_term($1,null,'Anon','2026-01-05','2026-03-31',40)`, [academy])).toMatch(/permission denied/);
  });

  it("refuse a repeated name, a back-to-front date range and a silly pass mark", async () => {
    expect(await failure(owner, `select save_report_term($1,null,'term 1 2026','2026-01-05','2026-03-31',40)`, [academy])).toMatch(/already have a term called/);
    expect(await failure(owner, `select save_report_term($1,null,'Backwards','2026-03-31','2026-01-05',40)`, [academy])).toMatch(/before the first day/);
    expect(await failure(owner, `select save_report_term($1,null,'Zero pass','2026-01-05','2026-03-31',0)`, [academy])).toMatch(/pass mark/);
    expect(await failure(owner, `select save_report_term($1,null,'X','2026-01-05','2026-03-31',40)`, [academy])).toMatch(/2 to 80/);
  });

  it("are read only through the functions: a student cannot read or write the tables", async () => {
    expect(await q(s1, `select * from report_terms`)).toHaveLength(0);
    expect(await q(owner, `select * from report_terms where academy_id=$1`, [academy])).toHaveLength(2);
    expect(await q(otherOwner, `select * from report_terms`)).toHaveLength(0);
    expect(await failure(owner, `insert into report_terms (academy_id,title,starts_on,ends_on) values ($1,'Direct','2026-01-01','2026-02-01')`, [academy])).toMatch(/permission denied/);
    expect(await failure(owner, `update report_terms set status='published' where id=$1`, [term])).toMatch(/permission denied/);
  });
});

describe("tests and marks", () => {
  it("add tests to a term, and refuse a clash or a bad full-marks value", async () => {
    hifz = (await q(classesHelper, `select save_assessment($1,null,'Hifz','Monthly test',50,'2026-02-10',$2) r`, [term, batch]))[0].r;
    quran = (await q(owner, `select save_assessment($1,null,'Quran','Final',100,'2026-03-20',null) r`, [term]))[0].r;
    await q(owner, `select save_assessment($1,null,'Quran','Mid term',50,'2026-02-15',null)`, [term]);
    expect(await failure(owner, `select save_assessment($1,null,'quran','final',100,null,null)`, [term])).toMatch(/already has/);
    expect(await failure(owner, `select save_assessment($1,null,'Fiqh','Quiz',0,null,null)`, [term])).toMatch(/Full marks/);
    expect(await failure(owner, `select save_assessment($1,null,'Fiqh','Quiz',1001,null,null)`, [term])).toMatch(/Full marks/);
    expect(await failure(owner, `select save_assessment($1,null,'Fiqh','Quiz',20,null,$2)`, [term, (await su(`select id from academy_batches where academy_id=$1`, [other]))[0]?.id ?? "00000000-0000-0000-0000-000000000000"])).toMatch(/does not belong/);
    expect(await failure(feesHelper, `select save_assessment($1,null,'Fiqh','Quiz',20,null,null)`, [term])).toMatch(/Not allowed/);
  });

  it("the sheet lists the batch's students for a batch test and every student otherwise", async () => {
    const batchSheet = await q(classesHelper, `select * from assessment_sheet($1)`, [hifz]);
    expect(batchSheet.map((r) => r.student_id).sort()).toEqual([s1, s2].sort());
    const everyone = await q(owner, `select * from assessment_sheet($1)`, [quran]);
    expect(everyone.map((r) => r.student_id).sort()).toEqual([s1, s2, s3].sort());
    expect(await failure(s1, `select * from assessment_sheet($1)`, [quran])).toMatch(/Not allowed/);
    expect(await failure(teacher, `select * from assessment_sheet($1)`, [quran])).toMatch(/Not allowed/);
  });

  it("save marks in bulk, clear a mark, and refuse impossible ones", async () => {
    const n = await q(classesHelper, `select save_marks($1,$2::jsonb) r`, [hifz, JSON.stringify([
      { student_id: s1, marks: 45 }, { student_id: s2, marks: 30.5, note: "Needs to revise" },
    ])]);
    expect(n[0].r).toBe(2);
    await q(owner, `select save_marks($1,$2::jsonb)`, [quran, JSON.stringify([{ student_id: s1, marks: 88 }, { student_id: s2, absent: true }, { student_id: s3, marks: 60 }])]);
    expect(await failure(owner, `select save_marks($1,$2::jsonb)`, [quran, JSON.stringify([{ student_id: s1, marks: 101 }])])).toMatch(/between 0 and 100/);
    expect(await failure(owner, `select save_marks($1,$2::jsonb)`, [quran, JSON.stringify([{ student_id: s1, marks: -1 }])])).toMatch(/between 0 and 100/);
    expect(await failure(owner, `select save_marks($1,$2::jsonb)`, [quran, JSON.stringify([{ student_id: s1, marks: "abc" }])])).toMatch(/not a number/);
    expect(await failure(owner, `select save_marks($1,$2::jsonb)`, [quran, JSON.stringify([{ student_id: outsider, marks: 5 }])])).toMatch(/not a student/);
    expect(await failure(owner, `select save_marks($1,$2::jsonb)`, [quran, JSON.stringify([{ student_id: s1, marks: 5 }, { student_id: outsider, marks: 5 }])])).toMatch(/not a student/);
    // the whole call is refused, so the first row of the failed call did not stick
    expect((await su(`select marks from report_marks where assessment_id=$1 and student_id=$2`, [quran, s1]))[0].marks).toBe("88.00");
    await q(owner, `select save_marks($1,$2::jsonb)`, [quran, JSON.stringify([{ student_id: s3 }])]);
    expect(await su(`select 1 from report_marks where assessment_id=$1 and student_id=$2`, [quran, s3])).toHaveLength(0);
    await q(owner, `select save_marks($1,$2::jsonb)`, [quran, JSON.stringify([{ student_id: s3, marks: 60 }])]);
    expect(await failure(s1, `select save_marks($1,$2::jsonb)`, [quran, JSON.stringify([{ student_id: s1, marks: 100 }])])).toMatch(/Not allowed/);
  });

  it("will not lower full marks below a mark already given", async () => {
    expect(await failure(owner, `select save_assessment($1,$2,'Quran','Final',80,'2026-03-20',null)`, [term, quran])).toMatch(/more than 80/);
  });
});

describe("the card", () => {
  it("adds up each subject and the term, treating absent as zero and unentered as not counted", async () => {
    const [{ c }] = await q(owner, `select staff_report_card($1,$2) c`, [term, s1]);
    expect(c.student_name).toMatch(/s1/i);
    expect(c.academy_id).toBe(academy);
    expect(c.max_total).toBe(150);
    expect(c.marks_total).toBe(133);
    expect(c.percent).toBe(88.7);
    expect(c.grade).toBe("A");
    expect(c.passed).toBe(true);
    const hifzRow = c.subjects.find((s: any) => s.subject === "Hifz");
    expect(hifzRow).toMatchObject({ max_total: 50, marks_total: 45, percent: 90, grade: "A+" });
    const quranRow = c.subjects.find((s: any) => s.subject === "Quran");
    // the Mid term test has no mark for s1 yet: listed, not counted
    expect(quranRow.tests).toHaveLength(2);
    expect(quranRow).toMatchObject({ max_total: 100, marks_total: 88 });
    const [{ c: c2 }] = await q(owner, `select staff_report_card($1,$2) c`, [term, s2]);
    expect(c2.max_total).toBe(150);
    expect(c2.marks_total).toBe(30.5);
    expect(c2.passed).toBe(false);
    expect(c2.grade).toBe("F");
    expect(c2.subjects.find((s: any) => s.subject === "Quran").tests.find((t: any) => t.title === "Final")).toMatchObject({ absent: true, marks: null });
  });

  it("counts attendance on the days of the term, the way the attendance pages count it", async () => {
    const sess = async (day: string, status = "held") => (await su(`insert into class_sessions (academy_id,batch_id,title,starts_at,ends_at,status) values ($1,$2,'Lesson',$3::timestamptz,$3::timestamptz + interval '1 hour',$4) returning id`, [academy, batch, `${day}T10:00:00+05:00`, status]))[0].id as string;
    const a = await sess("2026-02-01"), b = await sess("2026-02-02"), c = await sess("2026-02-03"), d = await sess("2026-02-04"), outside = await sess("2026-05-01");
    for (const [id, st] of [[a, "present"], [b, "late"], [c, "absent"], [d, "excused"], [outside, "absent"]] as const) {
      await su(`insert into class_attendance (session_id,student_id,batch_id,academy_id,status) values ($1,$2,$3,$4,$5)`, [id, s1, batch, academy, st]);
    }
    const [{ c: card }] = await q(owner, `select staff_report_card($1,$2) c`, [term, s1]);
    expect(card.attendance).toEqual({ present: 1, late: 1, absent: 1, excused: 1, percent: 67 });
    const [{ c: none }] = await q(owner, `select staff_report_card($1,$2) c`, [term, s3]);
    expect(none.attendance).toBeNull();
  });

  it("carries the remark and conduct, which only the academy can write", async () => {
    await q(classesHelper, `select save_report_remark($1,$2,'Hard working and polite.','excellent')`, [term, s1]);
    expect(await failure(owner, `select save_report_remark($1,$2,'x','bad value')`, [term, s1])).toMatch(/conduct/);
    expect(await failure(owner, `select save_report_remark($1,$2,'x',null)`, [term, outsider])).toMatch(/not a student/);
    expect(await failure(feesHelper, `select save_report_remark($1,$2,'x',null)`, [term, s1])).toMatch(/Not allowed/);
    expect(await failure(s1, `select save_report_remark($1,$2,'I am great',null)`, [term, s1])).toMatch(/Not allowed/);
    const [{ c }] = await q(owner, `select staff_report_card($1,$2) c`, [term, s1]);
    expect(c).toMatchObject({ remark: "Hard working and polite.", conduct: "excellent" });
  });

  it("the results table lists everyone with marks, with totals and grades", async () => {
    const rows = await q(classesHelper, `select * from term_results($1)`, [term]);
    expect(rows.map((r) => r.student_id).sort()).toEqual([s1, s2, s3].sort());
    const r1 = rows.find((r) => r.student_id === s1);
    expect(r1).toMatchObject({ tests_marked: 2, grade: "A", passed: true, has_remark: true });
    expect(Number(r1.percent)).toBe(88.7);
    expect(rows.find((r) => r.student_id === s2)).toMatchObject({ passed: false });
    expect(await failure(feesHelper, `select * from term_results($1)`, [term])).toMatch(/Not allowed/);
    expect(await failure(s1, `select * from term_results($1)`, [term])).toMatch(/Not allowed/);
  });
});

describe("publishing", () => {
  it("shows a student nothing while the term is a draft", async () => {
    expect((await q(s1, `select my_report_cards($1) r`, [academy]))[0].r).toEqual([]);
    expect(await failure(s1, `select staff_report_card($1,$2)`, [term, s1])).toMatch(/Not allowed/);
  });

  it("refuses to publish a term with no marks", async () => {
    const empty = (await q(owner, `select save_report_term($1,null,'Empty term','2026-07-01','2026-09-30',40) r`, [academy]))[0].r;
    expect(await failure(owner, `select set_report_term_published($1,true)`, [empty])).toMatch(/Enter some marks/);
    await q(owner, `select delete_report_term($1)`, [empty]);
    expect(await su(`select 1 from report_terms where id=$1`, [empty])).toHaveLength(0);
  });

  it("publishing tells each marked student once, and only the helper-level staff may do it", async () => {
    expect(await failure(feesHelper, `select set_report_term_published($1,true)`, [term])).toMatch(/Not allowed/);
    expect(await failure(s1, `select set_report_term_published($1,true)`, [term])).toMatch(/Not allowed/);
    expect((await q(classesHelper, `select set_report_term_published($1,true) r`, [term]))[0].r).toBe(3);
    for (const s of [s1, s2, s3]) {
      const n = await su(`select * from notifications where user_id=$1 and kind='report_card'`, [s]);
      expect(n, String(s)).toHaveLength(1);
      expect(n[0]).toMatchObject({ link: "/learn/report-cards", title: "Your report card is ready: Term 1 2026" });
    }
    expect(await su(`select 1 from email_outbox where kind='report_card'`)).toHaveLength(3);
    expect(await failure(owner, `select set_report_term_published($1,true)`, [term])).toMatch(/already published/);
  });

  it("a published card is visible to its student alone", async () => {
    const mine = (await q(s1, `select my_report_cards($1) r`, [academy]))[0].r;
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ title: "Term 1 2026", student_id: s1, grade: "A", remark: "Hard working and polite." });
    expect((await q(s2, `select my_report_cards($1) r`, [academy]))[0].r[0].student_id).toBe(s2);
    expect((await q(outsider, `select my_report_cards($1) r`, [academy]))[0].r).toEqual([]);
    expect((await q(otherOwner, `select my_report_cards($1) r`, [academy]))[0].r).toEqual([]);
    expect(await failure(s1, `select staff_report_card($1,$2)`, [term, s2])).toMatch(/Not allowed/);
    expect(await failure(null, `select my_report_cards($1)`, [academy])).toMatch(/permission denied/);
  });

  it("a student with no marks in the term gets no card", async () => {
    const lone = await newUser(db, "lone");
    await su(`insert into memberships (academy_id,user_id,role) values ($1,$2,'student')`, [academy, lone]);
    expect((await q(lone, `select my_report_cards($1) r`, [academy]))[0].r).toEqual([]);
  });

  it("locks the tests of a published term but still lets marks be corrected", async () => {
    expect(await failure(owner, `select save_assessment($1,null,'Fiqh','Quiz',20,null,null)`, [term])).toMatch(/back to draft/);
    expect(await failure(owner, `select delete_assessment($1)`, [quran])).toMatch(/back to draft/);
    expect(await failure(owner, `select delete_report_term($1)`, [term])).toMatch(/back to draft/);
    await q(owner, `select save_marks($1,$2::jsonb)`, [quran, JSON.stringify([{ student_id: s3, marks: 65 }])]);
    expect((await q(s3, `select my_report_cards($1) r`, [academy]))[0].r[0].marks_total).toBe(65);
  });

  it("can be taken back to draft, hides the card again, and does not notify twice when republished", async () => {
    await q(owner, `select set_report_term_published($1,false)`, [term]);
    expect((await q(s1, `select my_report_cards($1) r`, [academy]))[0].r).toEqual([]);
    expect(await failure(owner, `select set_report_term_published($1,false)`, [term])).toMatch(/not published/);
    expect((await q(owner, `select set_report_term_published($1,true) r`, [term]))[0].r).toBe(0);
    expect(await su(`select 1 from notifications where kind='report_card'`)).toHaveLength(3);
  });

  it("keeps one academy's terms out of another's", async () => {
    expect(await failure(otherOwner, `select staff_report_card($1,$2)`, [term, s1])).toMatch(/Not allowed/);
    expect(await failure(otherOwner, `select save_marks($1,$2::jsonb)`, [quran, JSON.stringify([{ student_id: s1, marks: 1 }])])).toMatch(/Not allowed/);
    expect(await failure(otherOwner, `select set_report_term_published($1,false)`, [term])).toMatch(/Not allowed/);
    expect(await q(otherOwner, `select * from report_marks`)).toHaveLength(0);
  });

  it("deleting a draft term removes its tests and marks", async () => {
    await q(owner, `select set_report_term_published($1,false)`, [term]);
    await q(owner, `select delete_report_term($1)`, [term]);
    expect(await su(`select 1 from report_assessments where term_id=$1`, [term])).toHaveLength(0);
    expect(await su(`select 1 from report_marks where academy_id=$1`, [academy])).toHaveLength(0);
  });
});

describe("the check query in docs/DATABASE_MIGRATIONS.md", () => {
  it("returns 4 | 1 | 1", async () => {
    const r = (await su(`select
      (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('report_terms', 'report_assessments', 'report_marks', 'report_remarks')) as m38_tables,
      (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'my_report_cards') as m38_student_function,
      (select count(*) from pg_constraint where conname = 'notifications_kind_check' and pg_get_constraintdef(oid) like '%report_card%') as m38_notice_kind`))[0];
    expect([Number(r.m38_tables), Number(r.m38_student_function), Number(r.m38_notice_kind)]).toEqual([4, 1, 1]);
  });
});
