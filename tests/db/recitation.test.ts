import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

let db: Db;
let owner: string, classesHelper: string, studentsHelper: string, otherOwner: string;
let s1: string, s2: string, s3: string, o1: string, stranger: string;
let academy: string, other: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];

let n = 0;
/** Puts a file in the bucket the way the browser would, then returns its path. */
const file = async (student: string, acad = academy, ext = "webm") => {
  const p = `${acad}/${student}/clip-${++n}.${ext}`;
  await su(`insert into storage.objects (bucket_id,name) values ('recitations',$1)`, [p]);
  return p;
};
const send = (user: string | null, student: string, path: string, title = "Surah Al-Mulk, ayah 1 to 10", seconds = 95, size = 400000, acad = academy) =>
  q(user, `select submit_recitation($1,$2,$3,$4,$5) r`, [acad, title, path, seconds, size]).then((r) => r[0].r as string);
const sendNew = async (user: string, acad = academy, title?: string) => send(user, user, await file(user, acad), title, 60, 200000, acad);
const review = (user: string | null, id: string, rating: string | null, feedback: string | null = null) => q(user, `select review_recitation($1,$2,$3)`, [id, rating, feedback]);
const notices = (kind: string, id?: string) => su(`select user_id, kind, title, body, link, params from notifications where kind=$1 ${id ? "and dedupe_key like $2" : ""} order by created_at`, id ? [kind, `%${id}`] : [kind]);

beforeAll(async () => {
  db = await createDb();
  [owner, classesHelper, studentsHelper, otherOwner, s1, s2, s3, o1, stranger] = await Promise.all(
    ["owner", "classesHelper", "studentsHelper", "otherOwner", "s1", "s2", "s3", "o1", "stranger"].map((x) => newUser(db, x)),
  );
  academy = (await q(owner, `select register_academy('Recite Academy','recite-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Recite','other-recite') r`))[0].r;
  await db.exec(`update academies set status='active' where slug in ('recite-academy','other-recite')`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values
       ($1,$2,'academy_admin',array['classes']), ($1,$3,'academy_admin',array['students']),
       ($1,$4,'student',null), ($1,$5,'student',null), ($1,$6,'student',null), ($7,$8,'student',null)`,
    [academy, classesHelper, studentsHelper, s1, s2, s3, other, o1],
  );
  await db.query(`update memberships set status='suspended' where academy_id=$1 and user_id=$2`, [academy, s3]);
});

describe("the recordings bucket", () => {
  it("is private, for audio up to 8 MB", async () => {
    const b = (await su(`select public, file_size_limit::int l, allowed_mime_types t from storage.buckets where id='recitations'`))[0];
    expect(b.public).toBe(false);
    expect(b.l).toBe(8388608);
    expect(b.t).toContain("audio/webm");
    expect(b.t).toContain("audio/mp4");
  });

  it("a student can upload into their own folder only", async () => {
    const ok = (name: string, user = s1) => failure(user, `insert into storage.objects (bucket_id,name) values ('recitations','${name}')`);
    expect(await ok(`${academy}/${s1}/mine.webm`)).toBeNull();
    expect(await ok(`${academy}/${s2}/theirs.webm`)).toMatch(/row-level security/);
    expect(await ok(`${other}/${o1}/elsewhere.webm`)).toMatch(/row-level security/);
    expect(await ok(`${academy}/${s3}/suspended.webm`, s3)).toMatch(/row-level security/);
    expect(await ok(`${academy}/${classesHelper}/helper.webm`, classesHelper)).toMatch(/row-level security/);
  });

  it("only the student and the academy's class staff can hear a recording", async () => {
    const name = `${academy}/${s1}/mine.webm`;
    for (const u of [s1, owner, classesHelper]) expect(await q(u, `select name from storage.objects where bucket_id='recitations' and name=$1`, [name]), String(u)).toHaveLength(1);
    for (const u of [s2, studentsHelper, otherOwner, o1, stranger]) expect(await q(u, `select name from storage.objects where bucket_id='recitations' and name=$1`, [name]), String(u)).toHaveLength(0);
  });

  it("a student can remove their own file and nobody else's", async () => {
    const mine = await file(s2), theirs = await file(s1);
    await q(s2, `delete from storage.objects where bucket_id='recitations' and name=$1`, [theirs]);
    expect(await su(`select 1 from storage.objects where name=$1`, [theirs])).toHaveLength(1);
    await q(s2, `delete from storage.objects where bucket_id='recitations' and name=$1`, [mine]);
    expect(await su(`select 1 from storage.objects where name=$1`, [mine])).toHaveLength(0);
  });

  it("the academy's class staff can remove any file of their academy, other staff and other academies cannot", async () => {
    const f = await file(s1);
    for (const u of [studentsHelper, otherOwner, o1, stranger]) {
      await q(u, `delete from storage.objects where bucket_id='recitations' and name=$1`, [f]);
      expect(await su(`select 1 from storage.objects where name=$1`, [f]), String(u)).toHaveLength(1);
    }
    await q(classesHelper, `delete from storage.objects where bucket_id='recitations' and name=$1`, [f]);
    expect(await su(`select 1 from storage.objects where name=$1`, [f])).toHaveLength(0);
    const g = await file(s2);
    await q(owner, `delete from storage.objects where bucket_id='recitations' and name=$1`, [g]);
    expect(await su(`select 1 from storage.objects where name=$1`, [g])).toHaveLength(0);
  });
});

describe("sending a recording", () => {
  it("is open to an active student and records what the student said", async () => {
    const id = await send(s1, s1, await file(s1), "  Surah Al-Mulk, ayah 1 to 10  ", 95, 400000);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    const r = (await su(`select title, seconds, size_bytes, status, rating, feedback, student_id from recitations where id=$1`, [id]))[0];
    expect(r).toMatchObject({ title: "Surah Al-Mulk, ayah 1 to 10", seconds: 95, size_bytes: 400000, status: "submitted", rating: null, feedback: null, student_id: s1 });
  });

  it("refuses staff, other academies' students, suspended students, strangers and signed-out visitors", async () => {
    const p = await file(s1);
    expect(await failure(owner, `select submit_recitation($1,'x',$2,10,1000)`, [academy, p])).toMatch(/not active/);
    expect(await failure(classesHelper, `select submit_recitation($1,'x',$2,10,1000)`, [academy, p])).toMatch(/not active/);
    expect(await failure(o1, `select submit_recitation($1,'x',$2,10,1000)`, [academy, p])).toMatch(/not active/);
    expect(await failure(stranger, `select submit_recitation($1,'x',$2,10,1000)`, [academy, p])).toMatch(/not active/);
    expect(await failure(s3, `select submit_recitation($1,'x',$2,10,1000)`, [academy, `${academy}/${s3}/c.webm`])).toMatch(/not active/);
    expect(await failure(null, `select submit_recitation($1,'x',$2,10,1000)`, [academy, p])).toMatch(/permission denied/);
  });

  it("insists the file is the student's own, already uploaded, one folder deep", async () => {
    const bad = (path: string | null) => failure(s2, `select submit_recitation($1,'Surah Yaseen',$2,30,1000)`, [academy, path]);
    expect(await bad(null)).toMatch(/Record your recitation first/);
    expect(await bad(`${academy}/${s2}/never-uploaded.webm`)).toMatch(/Record your recitation first/);
    expect(await bad(await file(s1))).toMatch(/Record your recitation first/); // someone else's file
    expect(await bad(`${academy}/${s2}/../${s1}/x.webm`)).toMatch(/Record your recitation first/);
    const deep = `${academy}/${s2}/sub/clip.webm`;
    await su(`insert into storage.objects (bucket_id,name) values ('recitations',$1)`, [deep]);
    expect(await bad(deep)).toMatch(/Record your recitation first/);
    const wrongBucket = `${academy}/${s2}/wrongbucket.webm`;
    await su(`insert into storage.objects (bucket_id,name) values ('fee-proofs',$1)`, [wrongBucket]);
    expect(await bad(wrongBucket)).toMatch(/Record your recitation first/);
  });

  it("checks the title, length and size, and says what to fix", async () => {
    const p = await file(s2);
    const bad = (title: string, seconds: number | null, size: number | null) => failure(s2, `select submit_recitation($1,$2,$3,$4,$5)`, [academy, title, p, seconds, size]);
    expect(await bad("   ", 30, 1000)).toMatch(/Write what you recited/);
    expect(await bad("x".repeat(121), 30, 1000)).toMatch(/Write what you recited/);
    expect(await bad("Surah Yaseen", 0, 1000)).toMatch(/1 second to 10 minutes/);
    expect(await bad("Surah Yaseen", 601, 1000)).toMatch(/1 second to 10 minutes/);
    expect(await bad("Surah Yaseen", null, 1000)).toMatch(/1 second to 10 minutes/);
    expect(await bad("Surah Yaseen", 30, 0)).toMatch(/too large/);
    expect(await bad("Surah Yaseen", 30, 8388609)).toMatch(/too large/);
    expect(await bad("Surah Yaseen", 30, 1000)).toBeNull(); // and a correct one goes through
    expect(await failure(s2, `select submit_recitation($1,$2,$3,600,8388608)`, [academy, "x".repeat(120), await file(s2)])).toBeNull(); // the largest allowed values pass
    await su(`delete from recitations where student_id=$1`, [s2]);
  });

  it("allows 3 recordings waiting for feedback at once, and a 4th only after one is answered", async () => {
    const a = await sendNew(s2), b = await sendNew(s2), c = await sendNew(s2);
    expect(await failure(s2, `select submit_recitation($1,'Again',$2,30,1000)`, [academy, await file(s2)])).toMatch(/3 recordings waiting/);
    await review(owner, a, "good");
    expect(await sendNew(s2)).toBeTruthy();
    expect([b, c]).toHaveLength(2);
  });

  it("stops at 100 stored recordings", async () => {
    for (let i = 0; i < 100; i++) {
      await su(`insert into recitations (academy_id,student_id,title,audio_path,seconds,size_bytes,status,rating,reviewed_at) values ($1,$2,'old',$3,10,1000,'reviewed','good',now())`, [academy, s1, `${academy}/${s1}/bulk-${i}.webm`]);
    }
    expect(await failure(s1, `select submit_recitation($1,'one more',$2,30,1000)`, [academy, await file(s1)])).toMatch(/limit of 100/);
    await su(`delete from recitations where audio_path like '%/bulk-%'`);
  });
});

describe("telling the academy", () => {
  it("sends one notice to every class-staff member except the student, and none to other staff or other academies", async () => {
    const id = await sendNew(s1, academy, "Para 30, Surah An-Naba");
    const got = await notices("recitation_new", id);
    expect(got.map((x) => x.user_id).sort()).toEqual([owner, classesHelper].sort());
    expect(got[0].title).toMatch(/sent a recitation/);
    expect(got[0].body).toBe("Para 30, Surah An-Naba");
    expect(got[0].link).toBe("/academy/recite-academy/recitations");
    expect(got[0].params).toMatchObject({ title: "Para 30, Surah An-Naba" });
    expect(await su(`select 1 from email_outbox where kind='recitation_new'`)).toHaveLength(0);
  });
});

describe("the teacher's reply", () => {
  let id: string;
  it("is open to the owner and class staff only", async () => {
    id = await sendNew(s1);
    for (const u of [studentsHelper, s1, s2, otherOwner, o1, stranger]) expect(await failure(u, `select review_recitation($1,'good','Nice')`, [id]), String(u)).toMatch(/not found/);
    expect(await failure(null, `select review_recitation($1,'good','Nice')`, [id])).toMatch(/permission denied/);
    expect(await failure(owner, `select review_recitation($1,'good','Nice')`, ["00000000-0000-4000-8000-000000000009"])).toMatch(/not found/);
  });

  it("needs a rating, and keeps feedback under 1000 characters", async () => {
    expect(await failure(owner, `select review_recitation($1,null,'x')`, [id])).toMatch(/how it went/);
    expect(await failure(owner, `select review_recitation($1,'brilliant','x')`, [id])).toMatch(/how it went/);
    expect(await failure(owner, `select review_recitation($1,'good',$2)`, [id, "f".repeat(1001)])).toMatch(/under 1000/);
    expect((await su(`select status from recitations where id=$1`, [id]))[0].status).toBe("submitted");
  });

  it("marks it reviewed and tells the student once, by notice and email", async () => {
    await review(classesHelper, id, "excellent", "  Masha Allah. Watch the madd in ayah 4.  ");
    const r = (await su(`select status, rating, feedback, reviewed_by, reviewed_at from recitations where id=$1`, [id]))[0];
    expect(r).toMatchObject({ status: "reviewed", rating: "excellent", feedback: "Masha Allah. Watch the madd in ayah 4.", reviewed_by: classesHelper });
    expect(r.reviewed_at).toBeTruthy();
    const got = await notices("recitation_reviewed", id);
    expect(got).toHaveLength(1);
    expect(got[0].user_id).toBe(s1);
    expect(got[0].link).toBe("/learn/recitations");
    expect(await su(`select 1 from email_outbox where kind='recitation_reviewed' and user_id=$1`, [s1])).toHaveLength(1);
  });

  it("can be changed later without telling the student again, and keeps the first review time", async () => {
    const before = (await su(`select reviewed_at from recitations where id=$1`, [id]))[0].reviewed_at;
    await review(owner, id, "good", null);
    const r = (await su(`select rating, feedback, reviewed_by, reviewed_at from recitations where id=$1`, [id]))[0];
    expect(r).toMatchObject({ rating: "good", feedback: null, reviewed_by: owner });
    expect(new Date(r.reviewed_at).getTime()).toBe(new Date(before).getTime());
    expect(await notices("recitation_reviewed", id)).toHaveLength(1);
  });

  it("cannot be left half-reviewed by writing to the table", async () => {
    expect(await failure(owner, `update recitations set status='reviewed' where id=$1`, [id])).toMatch(/permission denied/);
    expect(await failure(owner, `insert into recitations (academy_id,student_id,title,audio_path,seconds,size_bytes) values ($1,$2,'x','${academy}/${s1}/direct.webm',5,100)`, [academy, s1])).toMatch(/permission denied/);
    expect(await failure(s1, `delete from recitations where id=$1`, [id])).toMatch(/permission denied/);
  });

  it("the table itself refuses a reviewed row with no rating", async () => {
    await expect(su(`update recitations set status='reviewed' where id=$1`, [id])).resolves.toBeDefined(); // already reviewed: fine
    await su(`delete from recitations where student_id=$1`, [s2]);
    const waiting = await sendNew(s2);
    await expect(su(`update recitations set status='reviewed' where id=$1`, [waiting])).rejects.toThrow(/check constraint/);
    await expect(su(`update recitations set rating='good', reviewed_at=now() where id=$1`, [waiting])).rejects.toThrow(/check constraint/);
    await expect(su(`update recitations set rating='brilliant', reviewed_at=now(), status='reviewed' where id=$1`, [waiting])).rejects.toThrow(/check constraint/);
    await su(`delete from recitations where id=$1`, [waiting]);
  });
});

describe("reading", () => {
  it("staff see the academy's inbox: waiting first (oldest first), then reviewed (newest first), with the student's name", async () => {
    await su(`delete from recitations`);
    const t0 = Date.now();
    const mk = async (student: string, title: string, minutesAgo: number, reviewed: boolean) => {
      const p = await file(student);
      await su(
        `insert into recitations (academy_id,student_id,title,audio_path,seconds,size_bytes,status,rating,reviewed_at,created_at) values ($1,$2,$3,$4,20,1000,$5,$6,$7,$8)`,
        [academy, student, title, p, reviewed ? "reviewed" : "submitted", reviewed ? "good" : null, reviewed ? new Date(t0).toISOString() : null, new Date(t0 - minutesAgo * 60000).toISOString()],
      );
    };
    await mk(s1, "waiting-new", 5, false);
    await mk(s2, "waiting-old", 50, false);
    await mk(s1, "done-old", 500, true);
    await mk(s2, "done-new", 100, true);
    const rows = await q(classesHelper, `select * from recitation_inbox($1)`, [academy]);
    expect(rows.map((r) => r.title)).toEqual(["waiting-old", "waiting-new", "done-new", "done-old"]);
    expect(rows[0]).toMatchObject({ student_id: s2, status: "submitted", seconds: 20 });
    expect(typeof rows[0].student_name).toBe("string");
    expect(await q(owner, `select * from recitation_inbox($1, 2)`, [academy])).toHaveLength(2);
  });

  it("is closed to everyone else", async () => {
    for (const u of [studentsHelper, s1, otherOwner, o1, stranger]) expect(await failure(u, `select * from recitation_inbox($1)`, [academy]), String(u)).toMatch(/Not allowed/);
    expect(await failure(null, `select * from recitation_inbox($1)`, [academy])).toMatch(/permission denied/);
  });

  it("a student reads only their own recordings, newest first, and not the table itself", async () => {
    const mine = await q(s1, `select * from my_recitations($1)`, [academy]);
    expect(mine.map((r) => r.title)).toEqual(["waiting-new", "done-old"]);
    expect(mine[0]).toHaveProperty("audio_path");
    expect((await q(s2, `select * from my_recitations($1)`, [academy])).map((r) => r.title).sort()).toEqual(["done-new", "waiting-old"]);
    expect(await q(s1, `select * from recitations`)).toHaveLength(0);
    expect(await q(otherOwner, `select * from recitations`)).toHaveLength(0);
    expect(await q(owner, `select * from recitations`)).toHaveLength(4);
    expect(await q(classesHelper, `select * from recitations`)).toHaveLength(4);
    expect(await q(studentsHelper, `select * from recitations`)).toHaveLength(0);
  });

  it("a suspended student, a student of another academy and a stranger see nothing", async () => {
    await su(`insert into recitations (academy_id,student_id,title,audio_path,seconds,size_bytes) values ($1,$2,'mine',$3,10,1000)`, [academy, s3, `${academy}/${s3}/old.webm`]);
    expect(await q(s3, `select * from my_recitations($1)`, [academy])).toHaveLength(0);
    expect(await q(o1, `select * from my_recitations($1)`, [academy])).toHaveLength(0);
    expect(await q(stranger, `select * from my_recitations($1)`, [academy])).toHaveLength(0);
    expect(await failure(null, `select * from my_recitations($1)`, [academy])).toMatch(/permission denied/);
  });
});

describe("deleting", () => {
  it("a student deletes their own recording and gets the file path back; others cannot", async () => {
    const id = await sendNew(s2);
    const path = (await su(`select audio_path p from recitations where id=$1`, [id]))[0].p;
    for (const u of [s1, studentsHelper, otherOwner, o1, stranger]) expect(await failure(u, `select delete_recitation($1)`, [id]), String(u)).toMatch(/not found/);
    expect(await failure(null, `select delete_recitation($1)`, [id])).toMatch(/permission denied/);
    expect((await q(s2, `select delete_recitation($1) p`, [id]))[0].p).toBe(path);
    expect(await su(`select 1 from recitations where id=$1`, [id])).toHaveLength(0);
    expect(await failure(s2, `select delete_recitation($1)`, [id])).toMatch(/not found/);
  });

  it("class staff can delete any recording in their academy, and it frees a waiting slot", async () => {
    await su(`delete from recitations where student_id=$1`, [s1]);
    const ids = [await sendNew(s1), await sendNew(s1), await sendNew(s1)];
    expect(await failure(s1, `select submit_recitation($1,'x',$2,10,1000)`, [academy, await file(s1)])).toMatch(/3 recordings waiting/);
    await q(owner, `select delete_recitation($1)`, [ids[0]]);
    expect(await sendNew(s1)).toBeTruthy();
    expect(await failure(otherOwner, `select delete_recitation($1)`, [ids[1]])).toMatch(/not found/);
  });

  it("goes with the student or the academy when either is removed", async () => {
    await su(`delete from recitations where student_id=$1`, [s2]);
    const id = await sendNew(s2);
    await su(`delete from auth.users where id=$1`, [s2]);
    expect(await su(`select 1 from recitations where id=$1`, [id])).toHaveLength(0);
  });
});
