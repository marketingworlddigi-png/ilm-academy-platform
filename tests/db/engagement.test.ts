import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

let db: Db;
let owner: string, fullAdmin: string, admissionsHelper: string, studentsHelper: string, otherOwner: string;
let s1: string, s2: string, s3: string, fresh: string, o1: string, visitor: string;
let academy: string, other: string, course: string, draftCourse: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];

const ask = (user: string | null, over: Partial<Record<"slug" | "name" | "phone" | "email" | "message" | "course", string | null>> = {}) => {
  const v = { slug: "ask-academy", name: "Bilal Ahmed", phone: "0300 1234567", email: null, message: "How much is the Tajweed course, and is there a trial class?", course: null, ...over };
  return q(user, `select submit_enquiry($1,$2,$3,$4,$5,$6) r`, [v.slug, v.name, v.phone, v.email, v.message, v.course]).then((r) => r[0].r as string);
};
async function publish(id: string) {
  const m = (await su(`insert into course_modules (course_id,title,position) values ($1,'Unit 1',1) returning id`, [id]))[0].id;
  await su(`insert into lessons (course_id,module_id,title,position,is_preview) values ($1,$2,'Lesson 1',1,true)`, [id, m]);
  await su(`update courses set status='published' where id=$1`, [id]);
}
const notices = (kind: string) => su(`select user_id, kind, title, body, link, params from notifications where kind=$1 order by created_at`, [kind]);

beforeAll(async () => {
  db = await createDb();
  [owner, fullAdmin, admissionsHelper, studentsHelper, otherOwner, s1, s2, s3, fresh, o1, visitor] = await Promise.all(
    ["owner", "fullAdmin", "admissionsHelper", "studentsHelper", "otherOwner", "s1", "s2", "s3", "fresh", "o1", "visitor"].map((x) => newUser(db, x)),
  );
  academy = (await q(owner, `select register_academy('Ask Academy','ask-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Ask','other-ask') r`))[0].r;
  await db.exec(`update academies set status='active' where slug in ('ask-academy','other-ask')`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values
       ($1,$2,'academy_admin',null), ($1,$3,'academy_admin',array['admissions']), ($1,$4,'academy_admin',array['students']),
       ($1,$5,'student',null), ($1,$6,'student',null), ($1,$7,'student',null), ($1,$8,'student',null), ($9,$10,'student',null)`,
    [academy, fullAdmin, admissionsHelper, studentsHelper, s1, s2, s3, fresh, other, o1],
  );
  // Everyone but the newest student joined more than a week ago; s3 is suspended.
  await db.query(`update memberships set created_at = now() - interval '30 days' where user_id = any ($1::uuid[]) and role = 'student'`, [[s1, s2, s3, o1]]);
  await db.query(`update memberships set status='suspended' where academy_id=$1 and user_id=$2`, [academy, s3]);
  await db.query(`update profiles set full_name='Ayesha Khan' where id=$1`, [s1]);
  await db.query(`update profiles set full_name='Zainab' where id=$1`, [s2]);
  course = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'tajweed','Tajweed basics',$2) returning id`, [academy, owner]))[0].id;
  draftCourse = (await q(owner, `insert into courses (academy_id,slug,title,created_by) values ($1,'draft','Draft course',$2) returning id`, [academy, owner]))[0].id;
  await publish(course);
});

describe("asking a question", () => {
  it("is open to a visitor who is not signed in, and keeps what they wrote", async () => {
    const id = await ask(null, { email: "bilal@example.com" });
    const [row] = await su(`select * from enquiries where id=$1`, [id]);
    expect(row).toMatchObject({ academy_id: academy, full_name: "Bilal Ahmed", phone: "0300 1234567", email: "bilal@example.com", status: "new", user_id: null, course_id: null });
  });

  it("records who asked when they are signed in, and can name a published course", async () => {
    const id = await ask(visitor, { phone: null, email: "Visitor@Example.com", course });
    const [row] = await su(`select user_id, email, course_id from enquiries where id=$1`, [id]);
    expect(row).toMatchObject({ user_id: visitor, email: "visitor@example.com", course_id: course });
  });

  it("checks the details", async () => {
    expect(await failure(null, `select submit_enquiry('ask-academy','B','0300 1234567',null,'A real question here',null)`)).toMatch(/Enter your name/);
    expect(await failure(null, `select submit_enquiry('ask-academy','Bilal',null,null,'A real question here',null)`)).toMatch(/phone or WhatsApp number or an email/);
    expect(await failure(null, `select submit_enquiry('ask-academy','Bilal','abc',null,'A real question here',null)`)).toMatch(/valid phone/);
    expect(await failure(null, `select submit_enquiry('ask-academy','Bilal',null,'not-an-email','A real question here',null)`)).toMatch(/valid email/);
    expect(await failure(null, `select submit_enquiry('ask-academy','Bilal','0300 1234567',null,'Hi',null)`)).toMatch(/Write your question/);
    expect(await failure(null, `select submit_enquiry('ask-academy','Bilal','0300 1234567',null,$1,null)`, ["x".repeat(1001)])).toMatch(/Write your question/);
  });

  it("refuses an unknown academy, a paused one, and a course that is not published or not theirs", async () => {
    expect(await failure(null, `select submit_enquiry('nope','Bilal','0300 1234567',null,'A real question here',null)`)).toMatch(/not taking questions/);
    expect(await failure(null, `select submit_enquiry('ask-academy','Bilal','0311 7654321',null,'A real question here',$1)`, [draftCourse])).toMatch(/Course not found/);
    const rival = (await q(otherOwner, `insert into courses (academy_id,slug,title,created_by) values ($1,'rival','Rival',$2) returning id`, [other, otherOwner]))[0].id;
    await publish(rival);
    expect(await failure(null, `select submit_enquiry('ask-academy','Bilal','0311 7654321',null,'A real question here',$1)`, [rival])).toMatch(/Course not found/);
    await su(`update academies set status='suspended' where id=$1`, [other]);
    expect(await failure(null, `select submit_enquiry('other-ask','Bilal','0311 7654321',null,'A real question here',null)`)).toMatch(/not taking questions/);
    await su(`update academies set status='active' where id=$1`, [other]);
  });

  it("stops the same phone or email sending more than 3 a day, matching the phone however it is typed", async () => {
    await su(`delete from enquiries`);
    for (let i = 0; i < 3; i++) await ask(null, { phone: i === 1 ? "0300-123-4567" : "0300 1234567", message: `Question number ${i}, please reply` });
    // Spaces and dashes do not matter: the same digits count as the same number.
    expect(await failure(null, `select submit_enquiry('ask-academy','Bilal','0300 1234567',null,'Question number 4, please reply',null)`)).toMatch(/already sent a few questions today/);
    await ask(null, { phone: "0345 9999999", message: "A different person asking something" });
    await ask(null, { phone: null, email: "x@example.com", message: "First from this email, please reply" });
    for (let i = 0; i < 2; i++) await ask(null, { phone: null, email: "x@example.com", message: `Another from the same email ${i}` });
    expect(await failure(null, `select submit_enquiry('ask-academy','Bilal',null,'X@example.com','Fourth from the same email',null)`)).toMatch(/already sent a few questions today/);
    // Yesterday's questions no longer count.
    await su(`update enquiries set created_at = now() - interval '2 days'`);
    await ask(null, { message: "A new day, a new question to ask" });
  });

  it("limits the whole academy to 30 an hour and 1000 kept", async () => {
    await su(`delete from enquiries`);
    for (let i = 0; i < 30; i++) await su(`insert into enquiries (academy_id,full_name,phone,message) values ($1,'Bulk',$2,'Bulk question text')`, [academy, `0300${String(1000000 + i)}`]);
    expect(await failure(null, `select submit_enquiry('ask-academy','Late','0399 0000000',null,'A real question here',null)`)).toMatch(/many questions in the last hour/);
    await su(`update enquiries set created_at = now() - interval '2 hours'`);
    await ask(null, { phone: "0399 0000000" });
    for (let i = 0; i < 970; i++) await su(`insert into enquiries (academy_id,full_name,phone,message,created_at) values ($1,'Bulk',$2,'Bulk question text', now() - interval '3 days')`, [academy, `0400${String(2000000 + i)}`]);
    expect((await su(`select count(*)::int c from enquiries where academy_id=$1`, [academy]))[0].c).toBe(1001);
    expect(await failure(null, `select submit_enquiry('ask-academy','Late','0388 0000000',null,'A real question here',null)`)).toMatch(/question box is full/);
    await su(`delete from enquiries`);
  });

  it("tells the people who run admissions, and nobody else", async () => {
    await su(`delete from notifications`);
    const id = await ask(null, { course });
    const rows = await notices("enquiry_new");
    expect(rows.map((r) => r.user_id).sort()).toEqual([owner, fullAdmin, admissionsHelper].sort());
    expect(rows[0]).toMatchObject({ title: "New question from Bilal Ahmed", link: "/academy/ask-academy/enquiries" });
    expect(rows[0].params).toMatchObject({ name: "Bilal Ahmed", course: "Tajweed basics" });
    expect(await su(`select 1 from email_outbox where kind='enquiry_new'`)).toHaveLength(0);
    expect(id).toBeTruthy();
  });
});

describe("the enquiry inbox", () => {
  let waitingOld: string, waitingNew: string, handled: string;
  beforeAll(async () => {
    await su(`delete from enquiries`);
    waitingOld = await ask(null, { phone: "0300 1111111", message: "The oldest question still waiting" });
    waitingNew = await ask(null, { phone: "0300 2222222", message: "The newest question still waiting" });
    handled = await ask(null, { phone: "0300 3333333", message: "A question that is already answered" });
    await su(`update enquiries set created_at = now() - interval '3 hours' where id=$1`, [waitingOld]);
    await su(`update enquiries set created_at = now() - interval '1 hour' where id=$1`, [waitingNew]);
  });

  it("is read by owner, full administrators and admissions helpers only", async () => {
    for (const u of [owner, fullAdmin, admissionsHelper]) expect((await q(u, `select * from enquiry_inbox($1)`, [academy])).length, String(u)).toBe(3);
    for (const u of [studentsHelper, s1, otherOwner, visitor]) expect(await failure(u, `select * from enquiry_inbox($1)`, [academy]), String(u)).toMatch(/Not allowed/);
    expect(await failure(null, `select * from enquiry_inbox($1)`, [academy])).toMatch(/permission denied/);
    expect(await q(owner, `select * from enquiries`)).toHaveLength(3);
    expect(await q(studentsHelper, `select * from enquiries`)).toHaveLength(0);
    expect(await q(s1, `select * from enquiries`)).toHaveLength(0);
    expect(await failure(owner, `insert into enquiries (academy_id,full_name,phone,message) values ($1,'Sneaky','0300 0000000','written directly')`, [academy])).toMatch(/permission denied/);
  });

  it("lists waiting questions oldest first, then handled ones", async () => {
    await q(admissionsHelper, `select handle_enquiry($1,true,'Called back')`, [handled]);
    const rows = await q(owner, `select id, status, course_title from enquiry_inbox($1)`, [academy]);
    expect(rows.map((r) => r.id)).toEqual([waitingOld, waitingNew, handled]);
  });

  it("marks a question handled with a note, and can put it back", async () => {
    const [row] = await su(`select status, note, handled_by, handled_at from enquiries where id=$1`, [handled]);
    expect(row).toMatchObject({ status: "handled", note: "Called back", handled_by: admissionsHelper });
    expect(row.handled_at).not.toBeNull();
    await q(owner, `select handle_enquiry($1,false,null)`, [handled]);
    expect((await su(`select status, note, handled_by, handled_at from enquiries where id=$1`, [handled]))[0]).toMatchObject({ status: "new", note: null, handled_by: null, handled_at: null });
    await q(owner, `select handle_enquiry($1,true,'Done')`, [handled]);
  });

  it("keeps other academies and unrelated people out", async () => {
    for (const u of [studentsHelper, s1, otherOwner]) expect(await failure(u, `select handle_enquiry($1,true,null)`, [waitingOld]), String(u)).toMatch(/not found/);
    expect(await failure(owner, `select handle_enquiry($1,true,$2)`, [waitingOld, "n".repeat(501)])).toMatch(/under 500/);
    expect(await failure(otherOwner, `select delete_enquiry($1)`, [waitingOld])).toMatch(/not found/);
  });

  it("deletes a question", async () => {
    await q(admissionsHelper, `select delete_enquiry($1)`, [waitingNew]);
    expect(await su(`select 1 from enquiries where id=$1`, [waitingNew])).toHaveLength(0);
    expect(await failure(admissionsHelper, `select delete_enquiry($1)`, [waitingNew])).toMatch(/not found/);
  });
});

describe("writing a review", () => {
  it("is for active students who joined at least a week ago", async () => {
    const id = await q(s1, `select submit_review($1,5,'Clear teaching and patient teachers. My recitation improved a lot.') r`, [academy]).then((r) => r[0].r);
    expect(id).toBeTruthy();
    expect(await failure(fresh, `select submit_review($1,5,'I only just joined but I like it so far.')`, [academy])).toMatch(/after your first week/);
    for (const u of [s3, visitor, o1, owner, studentsHelper]) expect(await failure(u, `select submit_review($1,5,'Some words about the academy here.')`, [academy]), String(u)).toMatch(/Only students|first week/);
    expect(await failure(null, `select submit_review($1,5,'Some words about the academy here.')`, [academy])).toMatch(/permission denied/);
  });

  it("checks the rating and the words", async () => {
    for (const bad of [0, 6]) expect(await failure(s2, `select submit_review($1,$2,'Some words about the academy here.')`, [academy, bad])).toMatch(/1 to 5 stars/);
    expect(await failure(s2, `select submit_review($1,null,'Some words about the academy here.')`, [academy])).toMatch(/1 to 5 stars/);
    expect(await failure(s2, `select submit_review($1,4,'Short')`, [academy])).toMatch(/10 to 600/);
    expect(await failure(s2, `select submit_review($1,4,$2)`, [academy, "w".repeat(601)])).toMatch(/10 to 600/);
  });

  it("keeps one review per student; writing again replaces it", async () => {
    const first = (await su(`select id from academy_reviews where student_id=$1`, [s1]))[0].id;
    const again = await q(s1, `select submit_review($1,4,'Changed my mind a little: very good, but classes start late.') r`, [academy]).then((r) => r[0].r);
    expect(again).toBe(first);
    expect(await su(`select rating, body from academy_reviews where student_id=$1`, [s1])).toEqual([{ rating: 4, body: "Changed my mind a little: very good, but classes start late." }]);
  });

  it("tells the owner and full administrators once, by first name, and no one else", async () => {
    const rows = await notices("review_new");
    expect(rows.map((r) => r.user_id).sort()).toEqual([owner, fullAdmin].sort());
    expect(rows[0]).toMatchObject({ title: "Ayesha left a review", link: "/academy/ask-academy/reviews" });
    expect(rows[0].params).toMatchObject({ name: "Ayesha", rating: 5 });
  });

  it("shows the student their own state, and when they may write", async () => {
    const mine = (await q(s1, `select my_review_state($1) r`, [academy]))[0].r;
    expect(mine.eligible).toBe(true);
    expect(mine.review).toMatchObject({ rating: 4, hidden: false, reply: null });
    const waiting = (await q(fresh, `select my_review_state($1) r`, [academy]))[0].r;
    expect(waiting).toMatchObject({ eligible: false, review: null });
    expect(new Date(waiting.eligible_from).getTime()).toBeGreaterThan(Date.now());
    expect((await q(visitor, `select my_review_state($1) r`, [academy]))[0].r).toBeNull();
    expect((await q(s3, `select my_review_state($1) r`, [academy]))[0].r).toBeNull();
  });

  it("is read only by its writer, the owner and full administrators", async () => {
    expect(await q(s1, `select * from academy_reviews`)).toHaveLength(1);
    expect(await q(owner, `select * from academy_reviews`)).toHaveLength(1);
    expect(await q(fullAdmin, `select * from academy_reviews`)).toHaveLength(1);
    for (const u of [s2, admissionsHelper, studentsHelper, otherOwner, visitor]) expect(await q(u, `select * from academy_reviews`), String(u)).toHaveLength(0);
    expect(await q(null, `select * from academy_reviews`).catch(() => "denied")).toBe("denied");
    expect(await failure(s1, `update academy_reviews set rating=5`)).toMatch(/permission denied/);
    expect(await failure(owner, `insert into academy_reviews (academy_id,student_id,rating,body) values ($1,$2,5,'Written straight into the table')`, [academy, s2])).toMatch(/permission denied/);
  });
});

describe("running the reviews", () => {
  let id: string;
  beforeAll(async () => {
    await q(s2, `select submit_review($1,5,'Wonderful academy, I would recommend it to my family.')`, [academy]);
    id = (await su(`select id from academy_reviews where student_id=$1`, [s2]))[0].id;
  });

  it("lists every review, hidden or not, for the owner and full administrators only", async () => {
    for (const u of [owner, fullAdmin]) expect((await q(u, `select * from review_inbox($1)`, [academy])).length, String(u)).toBe(2);
    for (const u of [admissionsHelper, studentsHelper, s1, otherOwner]) expect(await failure(u, `select * from review_inbox($1)`, [academy]), String(u)).toMatch(/Not allowed/);
  });

  it("lets the academy reply, change the reply and remove it", async () => {
    await q(owner, `select reply_to_review($1,'  Thank you, Zainab. We are glad you are with us.  ')`, [id]);
    expect((await su(`select reply, replied_by from academy_reviews where id=$1`, [id]))[0]).toMatchObject({ reply: "Thank you, Zainab. We are glad you are with us.", replied_by: owner });
    await q(fullAdmin, `select reply_to_review($1,'Changed reply')`, [id]);
    expect((await su(`select reply, replied_by from academy_reviews where id=$1`, [id]))[0]).toMatchObject({ reply: "Changed reply", replied_by: fullAdmin });
    await q(owner, `select reply_to_review($1,'   ')`, [id]);
    expect((await su(`select reply, replied_by, replied_at from academy_reviews where id=$1`, [id]))[0]).toEqual({ reply: null, replied_by: null, replied_at: null });
    await q(owner, `select reply_to_review($1,'Thank you, Zainab.')`, [id]);
    expect(await failure(owner, `select reply_to_review($1,$2)`, [id, "r".repeat(601)])).toMatch(/under 600/);
    for (const u of [admissionsHelper, s2, otherOwner]) expect(await failure(u, `select reply_to_review($1,'No')`, [id]), String(u)).toMatch(/not found/);
  });

  it("hides a review only with a reason the student can read", async () => {
    expect(await failure(owner, `select set_review_hidden($1,true,null)`, [id])).toMatch(/reason for hiding/);
    expect(await failure(owner, `select set_review_hidden($1,true,'bad')`, [id])).toMatch(/reason for hiding/);
    for (const u of [admissionsHelper, s2, otherOwner]) expect(await failure(u, `select set_review_hidden($1,true,'Not a real student review')`, [id]), String(u)).toMatch(/not found/);
    await q(owner, `select set_review_hidden($1,true,'Contains a phone number')`, [id]);
    const mine = (await q(s2, `select my_review_state($1) r`, [academy]))[0].r.review;
    expect(mine).toMatchObject({ hidden: true, hidden_reason: "Contains a phone number" });
    expect(await failure(owner, `update academy_reviews set hidden=true, hidden_reason=null where id=$1`, [id])).toMatch(/permission denied/);
    expect(await failure(null, `select 1`)).toBeNull();
  });

  it("keeps a hidden review hidden when the student edits it, and shows it again when the academy chooses", async () => {
    await q(s2, `select submit_review($1,5,'Edited the words, still a wonderful academy for us.')`, [academy]);
    expect((await su(`select hidden, body from academy_reviews where id=$1`, [id]))[0]).toMatchObject({ hidden: true, body: "Edited the words, still a wonderful academy for us." });
    await q(fullAdmin, `select set_review_hidden($1,false,null)`, [id]);
    expect((await su(`select hidden, hidden_reason from academy_reviews where id=$1`, [id]))[0]).toEqual({ hidden: false, hidden_reason: null });
  });

  it("does not tell the academy again when a student edits a review", async () => {
    expect((await notices("review_new")).length).toBe(4);
  });
});

describe("what the public page shows", () => {
  it("is open to anyone and counts only reviews that are shown", async () => {
    const shown = (await q(null, `select public_reviews('ask-academy') r`))[0].r;
    expect(shown.count).toBe(2);
    expect(Number(shown.average)).toBe(4.5);
    expect(shown.stars).toEqual({ "1": 0, "2": 0, "3": 0, "4": 1, "5": 1 });
    expect(shown.items.map((i: any) => i.name).sort()).toEqual(["Ayesha", "Zainab"]);
    expect(JSON.stringify(shown)).not.toMatch(/Khan|student_id|hidden_reason/);

    const id = (await su(`select id from academy_reviews where student_id=$1`, [s2]))[0].id;
    await q(owner, `select set_review_hidden($1,true,'Posted by mistake')`, [id]);
    const after = (await q(null, `select public_reviews('ask-academy') r`))[0].r;
    expect(after.count).toBe(1);
    expect(Number(after.average)).toBe(4);
    expect(after.stars["5"]).toBe(0);
    expect(after.items).toHaveLength(1);
    await q(owner, `select set_review_hidden($1,false,null)`, [id]);
  });

  it("carries the academy's reply, orders newest first, and honours the limit", async () => {
    await su(`update academy_reviews set created_at = now() - interval '2 days' where student_id=$1`, [s1]);
    const r = (await q(null, `select public_reviews('ask-academy', 1) r`))[0].r;
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ name: "Zainab", rating: 5 });
    expect(r.items[0].reply).toBe("Thank you, Zainab.");
    expect(r.count).toBe(2);
  });

  it("has nothing to say about an academy with no reviews, an unknown one, or a suspended one", async () => {
    expect((await q(null, `select public_reviews('other-ask') r`))[0].r).toMatchObject({ count: 0, average: null, items: [] });
    expect((await q(null, `select public_reviews('no-such-academy') r`))[0].r).toBeNull();
    await su(`update academies set status='suspended' where id=$1`, [academy]);
    expect((await q(null, `select public_reviews('ask-academy') r`))[0].r).toBeNull();
    await su(`update academies set status='active' where id=$1`, [academy]);
  });

  it("does not let one academy's staff touch another's reviews", async () => {
    const id = (await su(`select id from academy_reviews where student_id=$1`, [s2]))[0].id;
    expect(await failure(otherOwner, `select reply_to_review($1,'Not mine')`, [id])).toMatch(/not found/);
    expect(await failure(otherOwner, `select * from review_inbox($1)`, [academy])).toMatch(/Not allowed/);
  });
});

describe("withdrawing a review", () => {
  it("lets a student delete their own, and only their own", async () => {
    expect(await failure(s1, `select delete_my_review($1)`, [other])).toMatch(/not written a review/);
    await q(s1, `select delete_my_review($1)`, [academy]);
    expect(await su(`select 1 from academy_reviews where student_id=$1`, [s1])).toHaveLength(0);
    expect(await su(`select 1 from academy_reviews where student_id=$1`, [s2])).toHaveLength(1);
    expect(await failure(s1, `select delete_my_review($1)`, [academy])).toMatch(/not written a review/);
    expect(await failure(null, `select delete_my_review($1)`, [academy])).toMatch(/permission denied/);
  });

  it("goes with the student when their account is deleted", async () => {
    await su(`delete from auth.users where id=$1`, [s2]);
    expect(await su(`select 1 from academy_reviews where academy_id=$1`, [academy])).toHaveLength(0);
  });
});
