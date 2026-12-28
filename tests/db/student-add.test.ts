import { beforeAll, describe, expect, it } from "vitest";
import { addedMessage, checkStudent, NO_FIELDS, studentRow, type AddStudentFields } from "@/modules/academy-platform/student-add";
import { as, createDb, newUser, type Db } from "./harness";

// "Add a student" sends one line through the spreadsheet import function, and may mark the request it came from as answered.
// The form checks the details first with its own rules: these tests make sure those rules and the database's never disagree.

let db: Db;
let owner: string, studentsHelper: string, admissionsHelper: string, visitor: string;
let academy: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const field = (over: Partial<AddStudentFields>): AddStudentFields => ({ ...NO_FIELDS, name: "Ayesha Khan", email: "ayesha@example.test", phone: "0300 1234567", ...over });
const send = (f: AddStudentFields, who: string | null = owner) =>
  q(who, `select import_students($1,$2::jsonb,null,null) r`, [academy, JSON.stringify([studentRow(f)])]).then((x) => x[0].r as { joined: number; waiting: number; skipped: number; problems: { reason: string }[] });

beforeAll(async () => {
  db = await createDb();
  [owner, studentsHelper, admissionsHelper, visitor] = await Promise.all(["owner", "studentsHelper", "admissionsHelper", "visitor"].map((n) => newUser(db, n)));
  academy = (await q(owner, `select register_academy('Add Academy','add-academy') r`))[0].r;
  await db.exec(`update academies set status='active'`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values ($1,$2,'academy_admin',array['students']), ($1,$3,'academy_admin',array['admissions'])`,
    [academy, studentsHelper, admissionsHelper],
  );
});

describe("the form's rules and the database's rules agree", () => {
  const good: Partial<AddStudentFields>[] = [
    {}, { phone: "" }, { phone: "+44 7700 900123" }, { phone: "(020) 7946-0958" }, { name: "Al" }, { name: "A".repeat(120) }, { email: "Mixed.Case@Example.test" },
  ];
  const bad: Partial<AddStudentFields>[] = [
    { name: "A" }, { name: "A".repeat(121) }, { email: "ayesha" }, { email: "ayesha@" }, { email: "ayesha@example" }, { email: "ay esha@example.test" },
    { phone: "12345" }, { phone: "abc1234567" }, { phone: "0300-123-4567 ext 9" }, { phone: "1".repeat(21) },
  ];

  it("lets through everything the database accepts", async () => {
    let n = 0;
    for (const over of good) {
      // each one needs its own email, because the same address twice is a different (and expected) problem
      const f = field({ ...over, email: over.email ?? `good${n++}@example.test` });
      expect(checkStudent(f), JSON.stringify(over)).toBeNull();
      expect(await send(f), JSON.stringify(over)).toMatchObject({ skipped: 0 });
    }
  });

  it("stops everything the database would skip, and the database really does skip it", async () => {
    for (const over of bad) {
      const f = field(over);
      expect(checkStudent(f), JSON.stringify(over)).not.toBeNull();
      const r = await send(f);
      expect(r, JSON.stringify(over)).toMatchObject({ joined: 0, waiting: 0, skipped: 1 });
      expect(addedMessage(r, f, null).ok).toBe(false);
    }
  });
});

describe("what the person is told", () => {
  it("matches what the database did: waiting for a new email, joined for an existing account", async () => {
    const waiting = await send(field({ email: "brand.new@example.test", name: "Brand New" }));
    expect(addedMessage(waiting, field({ email: "brand.new@example.test", name: "Brand New" }), null)).toMatchObject({ ok: true, waiting: true });
    expect(await su(`select 1 from student_preregistrations where academy_id=$1 and email='brand.new@example.test' and status='pending'`, [academy])).toHaveLength(1);

    await su(`insert into auth.users (email, raw_user_meta_data, email_confirmed_at) values ('has.account@example.test','{}'::jsonb,now())`);
    const joined = await send(field({ email: "Has.Account@Example.test", name: "Has Account" }));
    expect(addedMessage(joined, field({ email: "Has.Account@Example.test", name: "Has Account" }), null)).toMatchObject({ ok: true, waiting: false });
    expect(await su(`select 1 from memberships m join auth.users u on u.id=m.user_id where m.academy_id=$1 and u.email='has.account@example.test' and m.role='student' and m.status='active'`, [academy])).toHaveLength(1);
  });

  it("is for the students permission, so an admissions-only helper cannot add anyone", async () => {
    expect(await failure(admissionsHelper, `select import_students($1,$2::jsonb)`, [academy, JSON.stringify([studentRow(field({ email: "nope@example.test" }))])])).toMatch(/Not allowed/);
    expect((await send(field({ email: "by.helper@example.test" }), studentsHelper)).waiting).toBe(1);
  });
});

describe("marking the request as answered", () => {
  let request: string;
  beforeAll(async () => {
    request = (await q(visitor, `select submit_enquiry('add-academy','Bilal Ahmed','0300 7654321','bilal@example.test','ENROLLMENT REQUEST\nI would like to enroll in Tajweed.',null) r`))[0].r;
  });

  it("is refused for a helper with only the students permission, which the notice then explains", async () => {
    expect(await failure(studentsHelper, `select handle_enquiry($1,true,'Added as a student')`, [request])).toMatch(/not found/);
    expect((await su(`select status from enquiries where id=$1`, [request]))[0].status).toBe("new");
  });

  it("works for the admissions permission, and keeps the note", async () => {
    expect(await failure(admissionsHelper, `select handle_enquiry($1,true,'Added as a student')`, [request])).toBeNull();
    const row = (await su(`select status, note from enquiries where id=$1`, [request]))[0];
    expect(row).toEqual({ status: "handled", note: "Added as a student" });
  });
});
