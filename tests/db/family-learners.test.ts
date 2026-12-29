import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 60: several learners on one email address. The academy adds each family member as their own student, linked to the
// family's email, instead of the second person quietly landing on the first person's account.

let db: Db;
let owner: string, studentsHelper: string, admissionsHelper: string, outsider: string, otherOwner: string, holder: string;
let academy: string, other: string, sarf: string, otherCourse: string;
const FAMILY = "family.holder@example.test";

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};

type Added = { user_id: string; name: string; relation: string; enrolled: boolean };
const addFamily = (user: string | null, over: Record<string, unknown> = {}) => {
  const a = { academy, email: FAMILY, name: "Child One", phone: null, gender: null, relation: "child", course: null, batch: null, ...over };
  return q(user, `select add_family_learner($1,$2,$3,$4,$5,$6,$7,$8) r`, [a.academy, a.email, a.name, a.phone, a.gender, a.relation, a.course, a.batch]).then((r) => r[0].r as Added);
};
const saveBatch = (name: string, capacity: number | null) =>
  q(owner, `select save_batch(p_academy=>$1,p_name=>$2,p_course=>$3,p_capacity=>$4,p_status=>'open',p_auto_fill=>false) id`, [academy, name, sarf, capacity]).then((r) => r[0].id as string);

beforeAll(async () => {
  db = await createDb();
  [owner, studentsHelper, admissionsHelper, outsider, otherOwner, holder] = await Promise.all(
    ["owner", "studentsHelper", "admissionsHelper", "outsider", "otherOwner", "holder"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Family Academy','family-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Family Academy','other-family-academy') r`))[0].r;
  await su(`update academies set status='active'`);
  await su(
    `insert into memberships (academy_id,user_id,role,scopes) values ($1,$2,'academy_admin',array['students']), ($1,$3,'academy_admin',array['admissions'])`,
    [academy, studentsHelper, admissionsHelper],
  );
  sarf = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'sarf','Sarf Basics',$2) returning id`, [academy, owner]))[0].id;
  otherCourse = (await q(otherOwner, `insert into courses (academy_id,slug,title,created_by) values ($1,'fiqh','Fiqh',$2) returning id`, [other, otherOwner]))[0].id;
  // The person who owns the family email already has an account and is already a student here.
  await su(`update auth.users set email=$2 where id=$1`, [holder, FAMILY]);
  await su(`insert into memberships (academy_id,user_id,role) values ($1,$2,'student')`, [academy, holder]);
});

describe("adding a family member on an email that already has a student", () => {
  it("creates a separate student and leaves the account holder untouched", async () => {
    const r = await addFamily(owner, { name: "  Child   One ", phone: "0300 1234567", gender: "male", relation: "child", course: sarf });
    expect(r).toMatchObject({ name: "Child One", relation: "child", enrolled: true });
    expect(r.user_id).not.toBe(holder);

    const list = await q(owner, `select user_id, full_name, gender, course_count from academy_students($1) order by full_name`, [academy]);
    expect(list.map((s) => s.user_id)).toEqual(expect.arrayContaining([holder, r.user_id]));
    expect(list.find((s) => s.user_id === r.user_id)).toMatchObject({ full_name: "Child One", gender: "male", course_count: 1 });
    expect(list.find((s) => s.user_id === holder)).toMatchObject({ course_count: 0 });

    // The account holder's own record is exactly as it was.
    expect((await su(`select email from auth.users where id=$1`, [holder]))[0].email).toBe(FAMILY);
    expect(await su(`select 1 from enrollments e join courses c on c.id=e.course_id where e.user_id=$1`, [holder])).toHaveLength(0);
  });

  it("gives each family member their own enrolment and batch", async () => {
    const batch = await saveBatch("Evening", 10);
    const a = await addFamily(owner, { name: "Second Child", relation: "child", course: sarf, batch });
    const b = await addFamily(owner, { name: "Husband Person", relation: "spouse", course: sarf, batch });
    for (const id of [a.user_id, b.user_id]) {
      expect(await su(`select 1 from enrollments where user_id=$1 and course_id=$2`, [id, sarf])).toHaveLength(1);
      expect(await su(`select 1 from batch_students where student_id=$1 and batch_id=$2 and status='active'`, [id, batch])).toHaveLength(1);
    }
    expect(Number((await su(`select count(*)::int n from batch_students where batch_id=$1 and status='active'`, [batch]))[0].n)).toBe(2);
  });

  it("records who they belong to and how they are related", async () => {
    const rows = await q(owner, `select owner_email, relation from academy_family_learners($1) order by relation`, [academy]);
    expect(rows.every((r) => r.owner_email === FAMILY)).toBe(true);
    expect(rows.map((r) => r.relation)).toEqual(expect.arrayContaining(["child", "spouse"]));
  });

  it("works for every relation and keeps the family email in lower case", async () => {
    for (const relation of ["parent", "sibling", "other"]) {
      const r = await addFamily(owner, { email: "  Mixed.Case@Example.test ", name: `Relative ${relation}`, relation });
      expect(r.relation).toBe(relation);
    }
    const rows = await q(owner, `select owner_email from academy_family_learners($1) where owner_email like 'mixed%'`, [academy]);
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.owner_email === "mixed.case@example.test")).toBe(true);
  });
});

describe("the managed learner record", () => {
  it("cannot sign in and has no usable email address of its own", async () => {
    const r = await addFamily(owner, { name: "Managed Check", relation: "child" });
    const row = (await su(`select email, email_confirmed_at, raw_user_meta_data m from auth.users where id=$1`, [r.user_id]))[0];
    expect(row.email).toMatch(/^learner-[0-9a-f-]+@learners\.invalid$/);
    expect(row.m).toMatchObject({ full_name: "Managed Check", managed_learner: true });
    // The placeholder address is not what the family email resolves to.
    expect(await su(`select 1 from auth.users where lower(email)=$1`, [FAMILY])).toHaveLength(1);
  });

  it("has a profile, so the name shows up everywhere", async () => {
    const r = await addFamily(owner, { name: "Profile Check", relation: "child" });
    expect((await su(`select full_name from profiles where id=$1`, [r.user_id]))[0].full_name).toBe("Profile Check");
  });

  it("cannot be created or read directly by a signed-in user", async () => {
    expect(await failure(owner, `select create_managed_learner('X Y','x@learners.invalid')`)).toMatch(/permission denied/i);
    expect(await failure(owner, `select * from family_learners`)).toMatch(/permission denied/i);
    expect(await failure(null, `select add_family_learner($1,'a@b.test','Ab Cd',null,null,'child',null,null)`, [academy])).toMatch(/permission denied/i);
  });
});

describe("who may add a family member", () => {
  it("lets staff with the students permission do it, and nobody else", async () => {
    expect(await failure(studentsHelper, `select add_family_learner($1,$2,'Helper Added',null,null,'other',null,null)`, [academy, "helper.family@example.test"])).toBeNull();
    expect(await failure(admissionsHelper, `select add_family_learner($1,$2,'Nope Person',null,null,'other',null,null)`, [academy, "x.family@example.test"])).toMatch(/Not allowed/);
    expect(await failure(outsider, `select add_family_learner($1,$2,'Nope Person',null,null,'other',null,null)`, [academy, "x.family@example.test"])).toMatch(/Not allowed/);
    expect(await failure(otherOwner, `select add_family_learner($1,$2,'Nope Person',null,null,'other',null,null)`, [academy, "x.family@example.test"])).toMatch(/Not allowed/);
  });

  it("is signed-in only", async () => {
    expect(await failure(null, `select students_sharing_email($1,$2)`, [academy, FAMILY])).toMatch(/permission denied|Sign in/i);
  });

  it("does not let a helper without the classes permission use a batch", async () => {
    const batch = await saveBatch("Needs classes", 5);
    expect(await failure(studentsHelper, `select add_family_learner($1,$2,'Batch Try',null,null,'child',$3,$4)`, [academy, FAMILY, sarf, batch])).toMatch(/classes permission/);
  });

  it("refuses another academy's course or batch", async () => {
    expect(await failure(owner, `select add_family_learner($1,$2,'Wrong Course',null,null,'child',$3,null)`, [academy, FAMILY, otherCourse])).toMatch(/courses/);
    const foreign = (await q(otherOwner, `select save_batch(p_academy=>$1,p_name=>'Theirs') id`, [other]))[0].id;
    expect(await failure(owner, `select add_family_learner($1,$2,'Wrong Batch',null,null,'child',null,$3)`, [academy, FAMILY, foreign])).toMatch(/batches/);
  });
});

describe("what it refuses", () => {
  const bad = (over: Record<string, unknown>) =>
    failure(owner, `select add_family_learner($1,$2,$3,$4,$5,$6,null,null)`, [
      academy, over.email ?? "valid@example.test", over.name ?? "Valid Name", over.phone ?? null, over.gender ?? null, over.relation ?? "child",
    ]);

  it("checks the email, name, phone, gender and relation", async () => {
    expect(await bad({ email: "nope" })).toMatch(/email address is not valid/);
    expect(await bad({ name: "A" })).toMatch(/2 to 120/);
    expect(await bad({ name: "A".repeat(121) })).toMatch(/2 to 120/);
    expect(await bad({ phone: "12345" })).toMatch(/phone number is not valid/);
    expect(await bad({ gender: "other" })).toMatch(/male or female/);
    expect(await bad({ relation: "friend" })).toMatch(/related/);
    expect(await bad({ relation: "" })).toMatch(/related/);
  });

  it("does not add the same name twice under one email, in any letter case", async () => {
    await addFamily(owner, { email: "twice@example.test", name: "Same Name", relation: "child" });
    const again = await failure(owner, `select add_family_learner($1,'twice@example.test','same   NAME',null,null,'child',null,null)`, [academy]);
    expect(again).toMatch(/already added under this email/);
    // A different name on the same email is fine, and the same name on another email is fine.
    expect(await failure(owner, `select add_family_learner($1,'twice@example.test','Other Name',null,null,'child',null,null)`, [academy])).toBeNull();
    expect(await failure(owner, `select add_family_learner($1,'else@example.test','Same Name',null,null,'child',null,null)`, [academy])).toBeNull();
  });

  it("allows up to 12 family members on one email", async () => {
    for (let i = 0; i < 12; i++) await addFamily(owner, { email: "big.family@example.test", name: `Member Number ${i}`, relation: "other" });
    expect(await failure(owner, `select add_family_learner($1,'big.family@example.test','Member Thirteen',null,null,'other',null,null)`, [academy])).toMatch(/Up to 12/);
  });

  it("does not take students when the academy is not active", async () => {
    await su(`update academies set status='suspended' where id=$1`, [other]);
    expect(await failure(otherOwner, `select add_family_learner($1,'p@example.test','Pause Test',null,null,'child',null,null)`, [other])).not.toBeNull();
    await su(`update academies set status='active' where id=$1`, [other]);
  });
});

describe("a full batch undoes everything", () => {
  it("leaves no learner, no family row and no membership behind", async () => {
    const batch = await saveBatch("Tiny", 1);
    await addFamily(owner, { email: "tiny.family@example.test", name: "Takes The Seat", course: sarf, batch });
    const before = {
      users: Number((await su(`select count(*)::int n from auth.users`))[0].n),
      family: Number((await su(`select count(*)::int n from family_learners`))[0].n),
      members: Number((await su(`select count(*)::int n from memberships where role='student'`))[0].n),
    };
    expect(await failure(owner, `select add_family_learner($1,'tiny.family@example.test','No Seat Left',null,null,'child',$2,$3)`, [academy, sarf, batch])).not.toBeNull();
    expect({
      users: Number((await su(`select count(*)::int n from auth.users`))[0].n),
      family: Number((await su(`select count(*)::int n from family_learners`))[0].n),
      members: Number((await su(`select count(*)::int n from memberships where role='student'`))[0].n),
    }).toEqual(before);
  });
});

describe("who already uses an email address", () => {
  it("lists the account holder and the family members, with how they are related", async () => {
    const rows = await q(owner, `select learner_name, learner_relation, learner_state from students_sharing_email($1,$2)`, [academy, ` ${FAMILY.toUpperCase()} `]);
    expect(rows.find((r) => r.learner_relation === "self")).toMatchObject({ learner_state: "active" });
    expect(rows.map((r) => r.learner_name)).toEqual(expect.arrayContaining(["Child One", "Second Child", "Husband Person"]));
    expect(rows.filter((r) => r.learner_relation === "child").length).toBeGreaterThanOrEqual(2);
  });

  it("includes someone still waiting for the account holder to sign up", async () => {
    await q(owner, `select import_students($1,$2::jsonb,null,null) r`, [academy, JSON.stringify([{ name: "Waiting Person", email: "not.yet@example.test", phone: "" }])]);
    const rows = await q(owner, `select learner_name, learner_relation, learner_state from students_sharing_email($1,'not.yet@example.test')`, [academy]);
    expect(rows).toEqual([{ learner_name: "Waiting Person", learner_relation: "self", learner_state: "waiting" }]);
  });

  it("is empty for an email nobody here uses, and does not look at another academy", async () => {
    expect(await q(owner, `select 1 from students_sharing_email($1,'nobody@example.test')`, [academy])).toHaveLength(0);
    expect(await q(otherOwner, `select 1 from students_sharing_email($1,$2)`, [other, FAMILY])).toHaveLength(0);
  });

  it("is for staff with the students permission only", async () => {
    expect(await failure(admissionsHelper, `select * from students_sharing_email($1,$2)`, [academy, FAMILY])).toMatch(/Not allowed/);
    expect(await failure(outsider, `select * from students_sharing_email($1,$2)`, [academy, FAMILY])).toMatch(/Not allowed/);
    expect(await failure(studentsHelper, `select * from students_sharing_email($1,$2)`, [academy, FAMILY])).toBeNull();
  });
});

describe("the Students list", () => {
  it("shows relations for staff only, and only for this academy", async () => {
    expect((await q(owner, `select * from academy_family_learners($1)`, [academy])).length).toBeGreaterThan(3);
    expect(await q(otherOwner, `select * from academy_family_learners($1)`, [other])).toHaveLength(0);
    expect(await failure(admissionsHelper, `select * from academy_family_learners($1)`, [academy])).toMatch(/Not allowed/);
    expect(await failure(otherOwner, `select * from academy_family_learners($1)`, [academy])).toMatch(/Not allowed/);
  });

  it("keeps each learner's status separate: suspending one leaves the others", async () => {
    const a = await addFamily(owner, { email: "status.family@example.test", name: "Status One", relation: "child" });
    const b = await addFamily(owner, { email: "status.family@example.test", name: "Status Two", relation: "child" });
    await q(owner, `select set_student_status($1,$2,'suspended')`, [academy, a.user_id]);
    const list = await q(owner, `select user_id, status from academy_students($1) where user_id in ($2,$3)`, [academy, a.user_id, b.user_id]);
    expect(list.find((s) => s.user_id === a.user_id).status).toBe("suspended");
    expect(list.find((s) => s.user_id === b.user_id).status).toBe("active");
  });
});

describe("email for a family learner", () => {
  const notify = (users: string[], title: string) =>
    su(`select notify_users($1,$2::uuid[],'announcement',$3,'Body text',null,null,null,true) n`, [academy, users, title]);
  const outbox = (user: string) => su(`select to_email, subject from email_outbox where user_id=$1 order by created_at`, [user]);

  it("goes to the family's address with the learner's first name in front", async () => {
    const r = await addFamily(owner, { email: "inbox.family@example.test", name: "Maryam Khan", relation: "child" });
    await notify([r.user_id], "Class tomorrow");
    expect(await outbox(r.user_id)).toEqual([{ to_email: "inbox.family@example.test", subject: "Maryam: Class tomorrow" }]);
  });

  it("tells two children on one inbox apart", async () => {
    const a = await addFamily(owner, { email: "two.kids@example.test", name: "Idris Ali", relation: "child" });
    const b = await addFamily(owner, { email: "two.kids@example.test", name: "Hana Ali", relation: "child" });
    await notify([a.user_id, b.user_id], "Fee due");
    expect((await outbox(a.user_id))[0].subject).toBe("Idris: Fee due");
    expect((await outbox(b.user_id))[0].subject).toBe("Hana: Fee due");
    expect((await outbox(a.user_id))[0].to_email).toBe("two.kids@example.test");
  });

  it("is unchanged for an ordinary student: their own address, the plain subject", async () => {
    await notify([holder], "Plain subject");
    expect(await outbox(holder)).toEqual([{ to_email: FAMILY, subject: "Plain subject" }]);
  });

  it("still makes the in-app message, and still honours the switch for email", async () => {
    const r = await addFamily(owner, { email: "quiet.family@example.test", name: "Quiet Child", relation: "child" });
    await su(`insert into notification_prefs (user_id, email_enabled) values ($1,false)`, [r.user_id]);
    await notify([r.user_id], "No email please");
    expect(await outbox(r.user_id)).toHaveLength(0);
    expect(await su(`select 1 from notifications where user_id=$1 and title='No email please'`, [r.user_id])).toHaveLength(1);
  });
});

describe("removing the academy", () => {
  it("takes the family records with it", async () => {
    await addFamily(otherOwner, { academy: other, email: "gone.family@example.test", name: "Gone Child", relation: "child" });
    expect(Number((await su(`select count(*)::int n from family_learners where academy_id=$1`, [other]))[0].n)).toBe(1);
    await su(`delete from courses where academy_id=$1`, [other]);
    await su(`delete from academies where id=$1`, [other]);
    expect(Number((await su(`select count(*)::int n from family_learners where academy_id=$1`, [other]))[0].n)).toBe(0);
  });
});
