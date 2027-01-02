import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 68: joining a class goes through the platform, and a class reads its batch's link instead of copying it.
// Migration 70: a teacher or an administrator waits for the same ten-minute window as a student.

let db: Db;
let owner: string, classesHelper: string, feesHelper: string, teacher: string, otherTeacher: string, s1: string, s2: string, s3: string, outsider: string, otherOwner: string, platform: string;
let academy: string, other: string, batch: string, emptyBatch: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const minutesFromNow = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
const session = async (b: string, startsInMinutes: number, extra: { minutes?: number; url?: string | null; status?: string; title?: string } = {}) =>
  (await su(
    `insert into class_sessions (academy_id,batch_id,title,starts_at,ends_at,join_url,status)
     values ((select academy_id from academy_batches where id=$1),$1,$2,$3::timestamptz,$3::timestamptz + make_interval(mins => $4),$5,$6) returning id`,
    [b, extra.title ?? "Lesson", minutesFromNow(startsInMinutes), extra.minutes ?? 30, extra.url ?? null, extra.status ?? "scheduled"],
  ))[0].id as string;
const join = async (user: string | null, id: string, minutesBefore?: number) =>
  (await q(user, minutesBefore === undefined ? `select class_join($1) r` : `select class_join($1,$2) r`, minutesBefore === undefined ? [id] : [id, minutesBefore]))[0].r as Record<string, any>;
const clicks = async (id: string) => (await su(`select user_id from class_joins where session_id=$1 order by user_id`, [id])).map((r) => r.user_id as string);

beforeAll(async () => {
  db = await createDb();
  [owner, classesHelper, feesHelper, teacher, otherTeacher, s1, s2, s3, outsider, otherOwner, platform] = await Promise.all(
    ["owner", "classesHelper", "feesHelper", "teacher", "otherTeacher", "s1", "s2", "s3", "outsider", "otherOwner", "platform"].map((n) => newUser(db, n)),
  );
  await su(`insert into platform_admins (user_id) values ($1)`, [platform]);
  // These tests are about the join window, so they need several classes of one teacher, and of one student, close together in time.
  // The one-teacher-one-class rule (migration 73) has its own tests in teacher-clash.test.ts, and the one-student rule (migration 74)
  // in student-clash.test.ts.
  await db.exec(`alter table class_sessions disable trigger class_sessions_one_teacher`);
  await db.exec(`alter table class_sessions disable trigger class_sessions_one_student`);
  academy = (await q(owner, `select register_academy('Join Academy','join-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Academy','other-academy') r`))[0].r;
  await db.exec(`update academies set status='active'`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values
       ($1,$2,'academy_admin',array['classes']), ($1,$3,'academy_admin',array['fees']),
       ($1,$4,'instructor',null), ($1,$5,'instructor',null),
       ($1,$6,'student',null), ($1,$7,'student',null), ($1,$8,'student',null), ($9,$10,'student',null)`,
    [academy, classesHelper, feesHelper, teacher, otherTeacher, s1, s2, s3, other, outsider],
  );
  batch = (await q(owner, `select save_batch(p_academy=>$1,p_name=>'Evening',p_teacher=>$2,p_join_url=>'https://meet.example.com/evening') id`, [academy, teacher]))[0].id;
  emptyBatch = (await q(owner, `select save_batch(p_academy=>$1,p_name=>'No link batch',p_teacher=>$2) id`, [academy, teacher]))[0].id;
  await q(owner, `select add_batch_students($1, array[$2,$3]::uuid[])`, [batch, s1, s2]);
  await q(owner, `select add_batch_students($1, array[$2]::uuid[])`, [emptyBatch, s1]);
});

describe("class_join: who is let in, and when", () => {
  it("a student of the batch gets the link from ten minutes before the start until the class ends", async () => {
    const id = await session(batch, 5);
    expect(await join(s1, id)).toMatchObject({ state: "open", host: false, link: "https://meet.example.com/evening", batch: "Evening", title: "Lesson" });
    const running = await session(batch, -10, { minutes: 30 });
    expect(await join(s1, running)).toMatchObject({ state: "open" });
  });

  it("a student is held back before the window opens, and after the class is over", async () => {
    const later = await session(batch, 90);
    const early = await join(s1, later);
    expect(early).toMatchObject({ state: "early", host: false, link: null });
    expect(early.starts_at).toBeTruthy();
    const over = await session(batch, -120, { minutes: 30 });
    expect(await join(s1, over)).toMatchObject({ state: "ended", link: null });
  });

  it("the window length can be changed but stays between 0 and 60 minutes", async () => {
    const id = await session(batch, 30);
    expect((await join(s1, id, 10)).state).toBe("early");
    expect((await join(s1, id, 45)).state).toBe("open");
    // Asking for more than an hour is treated as an hour; asking for less than nothing is treated as nothing.
    const far = await session(batch, 90);
    expect((await join(s1, far, 5000)).state).toBe("early");
    const near = await session(batch, 5);
    expect((await join(s1, near, -5)).state).toBe("early");
  });

  it("a cancelled class never opens, for anyone", async () => {
    const id = await session(batch, 2, { status: "cancelled" });
    for (const u of [s1, teacher, owner, platform]) expect(await join(u, id), String(u)).toMatchObject({ state: "cancelled", link: null });
  });

  it("the batch's teacher, an academy admin with classes scope and a platform admin wait for the same window as a student", async () => {
    const days = await session(batch, 60 * 24 * 3);
    const hours = await session(batch, 600);
    const justBefore = await session(batch, 11);
    for (const u of [teacher, classesHelper, owner, platform]) {
      for (const [name, id] of [["days", days], ["hours", hours], ["eleven minutes", justBefore]] as const) {
        const held = await join(u, id);
        expect(held, `${name} ${u}`).toMatchObject({ state: "early", host: true, link: null });
        expect(held.starts_at, `${name} ${u}`).toBeTruthy();
      }
    }
  });

  it("they are let in from ten minutes before, and while the class runs", async () => {
    const opening = await session(batch, 9);
    const running = await session(batch, -10, { minutes: 30 });
    for (const u of [teacher, classesHelper, owner, platform]) {
      expect(await join(u, opening), `opening ${u}`).toMatchObject({ state: "open", host: true, link: "https://meet.example.com/evening" });
      expect(await join(u, running), `running ${u}`).toMatchObject({ state: "open", host: true, link: "https://meet.example.com/evening" });
    }
  });

  it("a teacher is not shut out once the class is over, because a lesson can overrun, but a student is", async () => {
    const over = await session(batch, -600, { minutes: 30 });
    for (const u of [teacher, classesHelper, owner, platform]) expect(await join(u, over), `over ${u}`).toMatchObject({ state: "open", host: true });
    expect(await join(s1, over)).toMatchObject({ state: "ended", link: null });
  });

  it("people with no part in the batch find nothing, and it looks the same as a class that does not exist", async () => {
    const id = await session(batch, 5);
    const missing = "00000000-0000-0000-0000-00000000dead";
    for (const u of [s3, outsider, otherTeacher, feesHelper, otherOwner]) {
      expect(await join(u, id), String(u)).toEqual({ state: "not_found" });
    }
    expect(await join(s1, missing)).toEqual({ state: "not_found" });
  });

  it("a visitor who is not signed in cannot ask", async () => {
    const id = await session(batch, 5);
    expect(await failure(null, `select class_join($1)`, [id])).toMatch(/permission denied/);
  });

  it("a student who left the batch is let out", async () => {
    const id = await session(batch, 5);
    await q(owner, `select remove_batch_student($1,$2)`, [batch, s2]);
    expect(await join(s2, id)).toEqual({ state: "not_found" });
    await q(owner, `select add_batch_students($1, array[$2]::uuid[])`, [batch, s2]);
    expect(await join(s2, id)).toMatchObject({ state: "open" });
  });
});

describe("class_join: the link comes from the batch, fresh every time", () => {
  it("a class without its own link follows a change to the batch link", async () => {
    const id = await session(batch, 5);
    expect((await join(s1, id)).link).toBe("https://meet.example.com/evening");
    await q(owner, `select save_batch(p_academy=>$1,p_id=>$2,p_name=>'Evening',p_teacher=>$3,p_join_url=>'https://meet.example.com/new-room')`, [academy, batch, teacher]);
    expect((await join(s1, id)).link).toBe("https://meet.example.com/new-room");
    await q(owner, `select save_batch(p_academy=>$1,p_id=>$2,p_name=>'Evening',p_teacher=>$3,p_join_url=>'https://meet.example.com/evening')`, [academy, batch, teacher]);
  });

  it("a class with its own link keeps it", async () => {
    const id = await session(batch, 5, { url: "https://zoom.example.com/j/777" });
    expect((await join(s1, id)).link).toBe("https://zoom.example.com/j/777");
  });

  it("a class in a batch with no link at all reads 'no_link' for students and for hosts", async () => {
    const id = await session(emptyBatch, 5);
    expect(await join(s1, id)).toMatchObject({ state: "no_link", link: null, host: false });
    expect(await join(teacher, id)).toMatchObject({ state: "no_link", link: null, host: true });
  });

  it("adding the batch link later makes the class open without touching the class", async () => {
    const id = await session(emptyBatch, 5);
    await q(owner, `select save_batch(p_academy=>$1,p_id=>$2,p_name=>'No link batch',p_teacher=>$3,p_join_url=>'https://meet.example.com/later')`, [academy, emptyBatch, teacher]);
    expect(await join(s1, id)).toMatchObject({ state: "open", link: "https://meet.example.com/later" });
    await q(owner, `select save_batch(p_academy=>$1,p_id=>$2,p_name=>'No link batch',p_teacher=>$3,p_join_url=>null)`, [academy, emptyBatch, teacher]);
  });
});

describe("class_join: who clicked in", () => {
  it("records a student who is let in, once, and nobody who is held back", async () => {
    const id = await session(batch, 5);
    await join(s1, id);
    await join(s1, id);
    expect(await clicks(id)).toEqual([s1]);
    const early = await session(batch, 300);
    await join(s2, early);
    expect(await clicks(early)).toEqual([]);
  });

  it("does not record the teacher, an admin or a platform admin", async () => {
    const id = await session(batch, 5);
    for (const u of [teacher, classesHelper, owner, platform]) await join(u, id);
    expect(await clicks(id)).toEqual([]);
  });

  it("is readable by the teacher, the academy's class managers and the student themselves, and nobody else", async () => {
    const id = await session(batch, 5);
    await join(s1, id);
    await join(s2, id);
    for (const u of [teacher, classesHelper, owner, platform]) expect((await q(u, `select user_id from class_joins where session_id=$1`, [id])).length, String(u)).toBe(2);
    expect((await q(s1, `select user_id from class_joins where session_id=$1`, [id])).map((r) => r.user_id)).toEqual([s1]);
    for (const u of [s3, outsider, otherTeacher, feesHelper, otherOwner]) expect(await q(u, `select 1 from class_joins where session_id=$1`, [id]), String(u)).toHaveLength(0);
  });

  it("can only be written through class_join", async () => {
    const id = await session(batch, 5);
    expect(await failure(s1, `insert into class_joins (session_id,user_id,batch_id,academy_id) select $1,$2,batch_id,academy_id from class_sessions where id=$1`, [id, s1])).toMatch(/permission denied/);
    expect(await failure(s1, `delete from class_joins`)).toMatch(/permission denied/);
    expect(await failure(null, `select 1 from class_joins`)).toMatch(/permission denied/);
  });

  it("goes when the class is deleted", async () => {
    const id = await session(batch, 5);
    await join(s1, id);
    await q(owner, `select delete_session($1)`, [id]);
    expect(await clicks(id)).toEqual([]);
  });
});

describe("new classes no longer copy the batch link", () => {
  it("save_session stores nothing when the link is empty or equals the batch link, and keeps a different one", async () => {
    const starts = (h: number) => minutesFromNow(h * 60);
    const a = (await q(teacher, `select save_session(p_batch=>$1,p_title=>'Class A',p_starts_at=>$2) id`, [batch, starts(700)]))[0].id;
    const b = (await q(teacher, `select save_session(p_batch=>$1,p_title=>'Class B',p_starts_at=>$2,p_join_url=>'https://meet.example.com/evening') id`, [batch, starts(701)]))[0].id;
    const c = (await q(teacher, `select save_session(p_batch=>$1,p_title=>'Class C',p_starts_at=>$2,p_join_url=>'https://zoom.example.com/j/9') id`, [batch, starts(702)]))[0].id;
    const rows = await su(`select id, join_url from class_sessions where id = any($1::uuid[])`, [[a, b, c]]);
    const byId = Object.fromEntries(rows.map((r) => [r.id, r.join_url]));
    expect(byId[a]).toBeNull();
    expect(byId[b]).toBeNull();
    expect(byId[c]).toBe("https://zoom.example.com/j/9");
  });

  it("still refuses a link that is not https", async () => {
    expect(await failure(teacher, `select save_session(p_batch=>$1,p_title=>'Class X',p_starts_at=>$2,p_join_url=>'http://meet.example.com/x')`, [batch, minutesFromNow(60 * 800)])).toMatch(/https:\/\//);
  });

  it("schedule_sessions does the same for a whole timetable", async () => {
    const tt = (await q(owner, `select save_batch(p_academy=>$1,p_name=>'Timetable',p_teacher=>$2,p_join_url=>'https://meet.example.com/tt') id`, [academy, teacher]))[0].id;
    await q(owner, `select schedule_sessions(p_batch=>$1,p_title=>'Class',p_weekdays=>array[1,3],p_start_time=>'17:30',p_minutes=>45,p_from=>current_date,p_weeks=>2)`, [tt]);
    await q(owner, `select schedule_sessions(p_batch=>$1,p_title=>'Other room',p_weekdays=>array[5],p_start_time=>'10:00',p_minutes=>45,p_from=>current_date,p_weeks=>2,p_join_url=>'https://zoom.example.com/j/5')`, [tt]);
    const rows = await su(`select title, join_url from class_sessions where batch_id=$1`, [tt]);
    expect(rows.filter((r) => r.title === "Class").every((r) => r.join_url === null)).toBe(true);
    expect(rows.filter((r) => r.title === "Other room").every((r) => r.join_url === "https://zoom.example.com/j/5")).toBe(true);
  });
});

describe("class reminders carry the session, not the raw link", () => {
  it("the reminder for a class has the session id and no join_url", async () => {
    const rb = (await q(owner, `select save_batch(p_academy=>$1,p_name=>'Reminder batch',p_teacher=>$2,p_join_url=>'https://meet.example.com/remind') id`, [academy, teacher]))[0].id;
    await q(owner, `select add_batch_students($1, array[$2]::uuid[])`, [rb, s1]);
    const id = await session(rb, 5 * 60, { title: "Reminder lesson" });
    expect((await su(`select queue_class_reminders() n`))[0].n).toBeGreaterThanOrEqual(1);
    const n = await su(`select params, link from notifications where user_id=$1 and kind='class_reminder' and params->>'title'='Reminder lesson'`, [s1]);
    expect(n).toHaveLength(1);
    expect(n[0].params).toMatchObject({ batch: "Reminder batch", title: "Reminder lesson", session_id: id });
    expect(n[0].params).not.toHaveProperty("join_url");
    expect(JSON.stringify(n[0])).not.toContain("meet.example.com");
    const mail = await su(`select params from email_outbox where user_id=$1 and kind='class_reminder' and params->>'title'='Reminder lesson'`, [s1]);
    expect(mail).toHaveLength(1);
    expect(mail[0].params.session_id).toBe(id);
    expect(mail[0].params).not.toHaveProperty("join_url");
  });
});

describe("who may run class_join", () => {
  it("is for signed-in people only", async () => {
    expect((await su(`select has_function_privilege('authenticated','class_join(uuid,integer)','execute') a, has_function_privilege('anon','class_join(uuid,integer)','execute') b`))[0]).toEqual({ a: true, b: false });
  });
});
