import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

let db: Db;
let owner: string, libHelper: string, studentsHelper: string, teacher: string, otherOwner: string;
let s1: string, s2: string, s3: string, o1: string, stranger: string;
let academy: string, other: string, course: string, course2: string, otherCourse: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];

const MB = 1048576;
const PDF = "application/pdf";
/** Puts a file in the bucket the way the browser would (as the given person, so the storage policy applies) and returns its path. */
const upload = async (user: string, acad = academy, ext = "pdf") => {
  const p = `${acad}/${crypto.randomUUID()}.${ext}`;
  await q(user, `insert into storage.objects (bucket_id,name) values ('academy-library',$1)`, [p]);
  return p;
};
/** Same, but as the database owner (for setting a scene without caring about who may upload). */
const put = async (acad = academy, ext = "pdf") => {
  const p = `${acad}/${crypto.randomUUID()}.${ext}`;
  await su(`insert into storage.objects (bucket_id,name) values ('academy-library',$1)`, [p]);
  return p;
};
const add = (user: string | null, path: string, o: Partial<{ academy: string; title: string; kind: string; desc: string | null; course: string | null; mime: string; size: number; rights: boolean }> = {}) =>
  q(user, `select add_academy_file($1,$2,$3,$4,$5,$6,$7,$8,$9) r`,
    [o.academy ?? academy, o.title ?? "Sarf notes", o.kind ?? "notes", o.desc ?? null, o.course ?? null, path, o.mime ?? PDF, o.size ?? 2 * MB, o.rights ?? true]).then((r) => r[0].r as string);
const addNew = async (title: string, o: Parameters<typeof add>[2] = {}) => add(owner, await put(o.academy ?? academy), { title, ...o });
/** Only the three files set up in beforeAll: other tests add files of their own to the same academy. */
const SEEDED = ["Course outline", "Sarf drills", "Answer key"];
const names = (rows: any[]) => rows.map((r) => r.title as string).filter((t) => SEEDED.includes(t)).sort();
const mine = (user: string | null, acad = academy) => q(user, `select * from my_library($1)`, [acad]);
const canOpen = async (user: string | null, path: string) => (await q(user, `select name from storage.objects where bucket_id='academy-library' and name=$1`, [path])).length === 1;

let open: string, forCourse: string, hidden: string;
let openPath: string, coursePath: string, hiddenPath: string;

beforeAll(async () => {
  db = await createDb();
  [owner, libHelper, studentsHelper, teacher, otherOwner, s1, s2, s3, o1, stranger] = await Promise.all(
    ["owner", "libHelper", "studentsHelper", "teacher", "otherOwner", "s1", "s2", "s3", "o1", "stranger"].map((x) => newUser(db, x)),
  );
  academy = (await q(owner, `select register_academy('Library Academy','library-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Library','other-library') r`))[0].r;
  await db.exec(`update academies set status='active' where slug in ('library-academy','other-library')`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values
       ($1,$2,'academy_admin',array['classes']), ($1,$3,'academy_admin',array['students']), ($1,$4,'instructor',null),
       ($1,$5,'student',null), ($1,$6,'student',null), ($1,$7,'student',null), ($8,$9,'student',null)`,
    [academy, libHelper, studentsHelper, teacher, s1, s2, s3, other, o1],
  );
  await db.query(`update memberships set status='suspended' where academy_id=$1 and user_id=$2`, [academy, s3]);
  course = (await su(`insert into courses (academy_id,slug,title,created_by) values ($1,'sarf','Sarf Basics',$2) returning id`, [academy, owner]))[0].id;
  course2 = (await su(`insert into courses (academy_id,slug,title,created_by) values ($1,'nahw','Nahw',$2) returning id`, [academy, owner]))[0].id;
  otherCourse = (await su(`insert into courses (academy_id,slug,title,created_by) values ($1,'their','Their course',$2) returning id`, [other, otherOwner]))[0].id;
  await db.query(`insert into enrollments (course_id,user_id) values ($1,$2)`, [course, s1]);

  openPath = await put(); coursePath = await put(); hiddenPath = await put();
  open = await add(owner, openPath, { title: "Course outline" });
  forCourse = await add(owner, coursePath, { title: "Sarf drills", kind: "worksheet", course });
  hidden = await add(owner, hiddenPath, { title: "Answer key", kind: "notes" });
  await q(owner, `select update_academy_file($1,'Answer key','notes',null,null,false)`, [hidden]);
});

describe("the plan's storage allowance", () => {
  it("is seeded per plan and cannot be negative", async () => {
    const rows = await su(`select code, storage_mb from academy_plans order by sort_order`);
    expect(rows).toEqual([{ code: "starter", storage_mb: 1024 }, { code: "growth", storage_mb: 10240 }, { code: "scale", storage_mb: 51200 }]);
    await expect(db.query(`update academy_plans set storage_mb = -5 where code='starter'`)).rejects.toThrow(/check/);
  });

  it("is read from the academy's plan, in bytes", async () => {
    expect(Number((await su(`select academy_storage_limit_bytes($1) b`, [academy]))[0].b)).toBe(1024 * MB);
  });
});

describe("the library bucket", () => {
  it("is private, for documents, images and audio up to 50 MB", async () => {
    const b = (await su(`select public, file_size_limit::int l, allowed_mime_types t from storage.buckets where id='academy-library'`))[0];
    expect(b.public).toBe(false);
    expect(b.l).toBe(52428800);
    expect(b.t).toContain("application/pdf");
    expect(b.t).toContain("audio/mpeg");
    expect(b.t).not.toContain("text/html");
  });

  it("the owner and a classes helper can upload into their academy's folder, nobody else", async () => {
    const ok = (user: string, acad = academy) => failure(user, `insert into storage.objects (bucket_id,name) values ('academy-library','${acad}/${crypto.randomUUID()}.pdf')`);
    expect(await ok(owner)).toBeNull();
    expect(await ok(libHelper)).toBeNull();
    expect(await ok(studentsHelper)).toMatch(/row-level security/);
    expect(await ok(teacher)).toMatch(/row-level security/);
    expect(await ok(s1)).toMatch(/row-level security/);
    expect(await ok(otherOwner)).toMatch(/row-level security/);
    expect(await ok(stranger)).toMatch(/row-level security/);
    expect(await ok(owner, other)).toMatch(/row-level security/);
  });

  it("stops uploads when the allowance is full and when the subscription has lapsed, but never stops reading", async () => {
    const tryUpload = () => failure(owner, `insert into storage.objects (bucket_id,name) values ('academy-library','${academy}/${crypto.randomUUID()}.pdf')`);
    await su(`update academy_plans set storage_mb = 3 where code='starter'`);
    // 2 MB course outline + 2 MB drills + 2 MB answer key are already counted: over 3 MB.
    expect(await tryUpload()).toMatch(/row-level security/);
    expect(await canOpen(owner, openPath)).toBe(true);
    await su(`update academy_plans set storage_mb = 1024 where code='starter'`);
    expect(await tryUpload()).toBeNull();
    await su(`update academy_subscriptions set status='active', paid_through = now() - interval '30 days' where academy_id=$1`, [academy]);
    expect(await tryUpload()).toMatch(/row-level security/);
    expect(await canOpen(owner, openPath)).toBe(true);
    await su(`update academy_subscriptions set status='trialing', paid_through=null, trial_ends_at = now() + interval '10 days' where academy_id=$1`, [academy]);
    expect(await tryUpload()).toBeNull();
  });
});

describe("adding a file", () => {
  it("only library staff can, and the academy's own folder only", async () => {
    const p = await put();
    for (const u of [studentsHelper, teacher, s1, otherOwner, stranger]) expect(await failure(u, `select add_academy_file($1,'X','notes',null,null,$2,$3,1000,true)`, [academy, p, PDF]), String(u)).toMatch(/cannot add files|Not allowed/);
    expect(await failure(null, `select add_academy_file($1,'X','notes',null,null,$2,$3,1000,true)`, [academy, p, PDF])).toMatch(/permission denied|Sign in/);
    const id = await add(libHelper, p, { title: "From the helper" });
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    const row = (await su(`select uploaded_by, rights_confirmed_at is not null as confirmed, size_bytes::int s from academy_files where id=$1`, [id]))[0];
    expect(row).toEqual({ uploaded_by: libHelper, confirmed: true, s: 2 * MB });
  });

  it("insists the academy confirms it may share the file", async () => {
    expect(await failure(owner, `select add_academy_file($1,'X','notes',null,null,$2,$3,1000,false)`, [academy, await put(), PDF])).toMatch(/may share this file/);
    expect(await failure(owner, `select add_academy_file($1,'X','notes',null,null,$2,$3,1000,null)`, [academy, await put(), PDF])).toMatch(/may share this file/);
  });

  it("checks the title, kind and description", async () => {
    const p = await put();
    expect(await failure(owner, `select add_academy_file($1,'  ','notes',null,null,$2,$3,1000,true)`, [academy, p, PDF])).toMatch(/title/);
    expect(await failure(owner, `select add_academy_file($1,$4,'notes',null,null,$2,$3,1000,true)`, [academy, p, PDF, "x".repeat(121)])).toMatch(/title/);
    expect(await failure(owner, `select add_academy_file($1,'X','video',null,null,$2,$3,1000,true)`, [academy, p, PDF])).toMatch(/kind of file this is/);
    expect(await failure(owner, `select add_academy_file($1,'X','notes',$4,null,$2,$3,1000,true)`, [academy, p, PDF, "x".repeat(501)])).toMatch(/description/);
  });

  it("only accepts a file that is really in this academy's folder, with a matching type", async () => {
    const mk = (path: string, mime = PDF) => failure(owner, `select add_academy_file($1,'X','notes',null,null,$2,$3,1000,true)`, [academy, path, mime]);
    expect(await mk(`${academy}/${crypto.randomUUID()}.pdf`)).toMatch(/Upload the file first/);          // never uploaded
    expect(await mk(await put(other))).toMatch(/Upload the file first/);                                  // another academy's folder
    expect(await mk(`${academy}/../${crypto.randomUUID()}.pdf`)).toMatch(/Upload the file first/);
    expect(await mk(await put(academy, "pdf"), "image/png")).toMatch(/not accepted/);                    // extension and type disagree
    expect(await mk(await put(academy, "pdf"), "text/html")).toMatch(/not accepted/);
    expect(await mk(await put(academy, "pdf"), "")).toMatch(/not accepted/);
    expect(await mk(await put(academy, "m4a"), "audio/x-m4a")).toBeNull();
    expect(await mk(await put(academy, "jpg"), "image/jpeg")).toBeNull();
  });

  it("checks the size and that a course belongs to the academy", async () => {
    expect(await failure(owner, `select add_academy_file($1,'X','notes',null,null,$2,$3,0,true)`, [academy, await put(), PDF])).toMatch(/up to 50 MB/);
    expect(await failure(owner, `select add_academy_file($1,'X','notes',null,null,$2,$3,60000000,true)`, [academy, await put(), PDF])).toMatch(/up to 50 MB/);
    expect(await failure(owner, `select add_academy_file($1,'X','notes',null,$4,$2,$3,1000,true)`, [academy, await put(), PDF, otherCourse])).toMatch(/does not belong/);
  });

  it("refuses when the plan's storage is full, counting recordings as well", async () => {
    const used = Number((await su(`select academy_storage_used_bytes($1) b`, [academy]))[0].b);
    await su(`update academy_plans set storage_mb = $1 where code='starter'`, [Math.ceil((used + 1 * MB) / MB)]);
    expect(await failure(owner, `select add_academy_file($1,'Too big','notes',null,null,$2,$3,${5 * MB},true)`, [academy, await put(), PDF])).toMatch(/storage is full/);
    // A student's recording takes the room too.
    await su(`insert into recitations (academy_id,student_id,title,audio_path,seconds,size_bytes) values ($1,$2,'Al-Mulk',$3,60,${7 * MB - 1})`, [academy, s1, `${academy}/${s1}/rec.webm`]);
    await su(`update academy_plans set storage_mb = 1024 where code='starter'`);
    const sum = (await q(owner, `select academy_storage($1) s`, [academy]))[0].s;
    expect(Number(sum.recitation_bytes)).toBe(7 * MB - 1);
    expect(Number(sum.library_bytes)).toBeGreaterThanOrEqual(6 * MB);
    expect(Number(sum.limit_bytes)).toBe(1024 * MB);
    expect(sum.can_upload).toBe(true);
    await su(`delete from recitations where audio_path=$1`, [`${academy}/${s1}/rec.webm`]);
  });

  it("leaves a trace in the audit log", async () => {
    const rows = await su(`select action, details->>'title' t from audit_logs where academy_id=$1 and action like 'library.%' order by created_at`, [academy]);
    expect(rows.map((r) => r.action)).toContain("library.added");
    expect(rows.some((r) => r.t === "Course outline")).toBe(true);
  });
});

describe("who can open what", () => {
  it("a student sees the academy-wide files and the files for their course, not hidden ones or other courses'", async () => {
    expect(names(await mine(s1))).toEqual(["Course outline", "Sarf drills"]);
  });

  it("a student not enrolled in the course sees only the academy-wide files", async () => {
    expect(names(await mine(s2))).toEqual(["Course outline"]);
  });

  it("a teacher sees every file that is switched on", async () => {
    expect(names(await mine(teacher))).toEqual(["Course outline", "Sarf drills"]);
  });

  it("a suspended student, a student of another academy and a stranger see nothing", async () => {
    for (const u of [s3, o1, stranger, otherOwner]) expect(await mine(u), String(u)).toHaveLength(0);
    expect(await failure(null, `select * from my_library($1)`, [academy])).toMatch(/permission denied/);
  });

  it("library staff see everything, including hidden files, with who added them", async () => {
    for (const u of [owner, libHelper]) {
      const rows = await q(u, `select * from academy_library($1)`, [academy]);
      expect(names(rows), String(u)).toEqual(expect.arrayContaining(["Answer key", "Course outline", "Sarf drills"]));
      expect(rows.find((r) => r.title === "Sarf drills").course_title).toBe("Sarf Basics");
    }
    for (const u of [studentsHelper, teacher, s1, otherOwner, stranger]) expect(await failure(u, `select * from academy_library($1)`, [academy]), String(u)).toMatch(/Not allowed/);
  });

  it("the bucket follows the same rules as the lists", async () => {
    expect(await canOpen(s1, openPath)).toBe(true);
    expect(await canOpen(s1, coursePath)).toBe(true);
    expect(await canOpen(s1, hiddenPath)).toBe(false);
    expect(await canOpen(s2, openPath)).toBe(true);
    expect(await canOpen(s2, coursePath)).toBe(false);
    expect(await canOpen(teacher, coursePath)).toBe(true);
    expect(await canOpen(teacher, hiddenPath)).toBe(false);
    for (const u of [s3, o1, stranger, otherOwner, studentsHelper]) for (const p of [openPath, coursePath, hiddenPath]) expect(await canOpen(u, p), `${u} ${p}`).toBe(false);
    for (const u of [owner, libHelper]) for (const p of [openPath, coursePath, hiddenPath]) expect(await canOpen(u, p), `${u} ${p}`).toBe(true);
    expect(await canOpen(null, openPath)).toBe(false);
  });

  it("the table itself is not readable by students or other academies", async () => {
    for (const u of [s1, teacher, otherOwner, stranger]) expect(await q(u, `select 1 from academy_files`), String(u)).toHaveLength(0);
    expect(await q(libHelper, `select 1 from academy_files`)).toHaveLength((await su(`select count(*)::int c from academy_files`))[0].c);
    expect(await failure(s1, `insert into academy_files (academy_id,title,file_path,mime_type,size_bytes,rights_confirmed_at) values ($1,'x','${academy}/a.pdf','${PDF}',1,now())`, [academy])).toMatch(/permission denied/);
  });

  it("a platform administrator can open any library file to act on a complaint", async () => {
    const admin = await newUser(db, "platformAdmin");
    await su(`insert into platform_admins (user_id) values ($1)`, [admin]);
    expect(await canOpen(admin, hiddenPath)).toBe(true);
    expect(await q(admin, `select 1 from academy_files where academy_id=$1`, [academy])).not.toHaveLength(0);
  });

  it("switching a file on or off, or changing its course, takes effect at once", async () => {
    await q(owner, `select update_academy_file($1,'Answer key','notes',null,null,true)`, [hidden]);
    expect(await canOpen(s2, hiddenPath)).toBe(true);
    expect(names(await mine(s2))).toContain("Answer key");
    await q(libHelper, `select update_academy_file($1,'Answer key','notes',null,$2,true)`, [hidden, course]);
    expect(await canOpen(s2, hiddenPath)).toBe(false);
    expect(await canOpen(s1, hiddenPath)).toBe(true);
    await q(owner, `select update_academy_file($1,'Answer key','notes',null,null,false)`, [hidden]);
    expect(await canOpen(s1, hiddenPath)).toBe(false);
    // A student who leaves the course loses its files.
    await su(`update enrollments set status='removed' where course_id=$1 and user_id=$2`, [course, s1]);
    expect(names(await mine(s1))).toEqual(["Course outline"]);
    expect(await canOpen(s1, coursePath)).toBe(false);
    await su(`update enrollments set status='active' where course_id=$1 and user_id=$2`, [course, s1]);
  });
});

describe("changing and removing files", () => {
  it("only library staff of that academy can edit one, and the checks still apply", async () => {
    for (const u of [studentsHelper, teacher, s1, otherOwner, stranger]) expect(await failure(u, `select update_academy_file($1,'Hacked','notes',null,null,true)`, [open]), String(u)).toMatch(/not found/);
    expect(await failure(owner, `select update_academy_file($1,'','notes',null,null,true)`, [open])).toMatch(/title/);
    expect(await failure(owner, `select update_academy_file($1,'Fine','tape',null,null,true)`, [open])).toMatch(/kind/);
    expect(await failure(owner, `select update_academy_file($1,'Fine','notes',null,$2,true)`, [open, otherCourse])).toMatch(/does not belong/);
    await q(libHelper, `select update_academy_file($1,'Course outline v2','book','Read this first',null,true)`, [open]);
    const r = (await su(`select title, kind, description from academy_files where id=$1`, [open]))[0];
    expect(r).toEqual({ title: "Course outline v2", kind: "book", description: "Read this first" });
    await q(owner, `select update_academy_file($1,'Course outline','notes',null,null,true)`, [open]);
  });

  it("deleting hands back the path, removes the row, and only library staff can", async () => {
    const path = await put();
    const id = await add(owner, path, { title: "Delete me" });
    for (const u of [studentsHelper, teacher, s1, otherOwner, stranger]) expect(await failure(u, `select delete_academy_file($1)`, [id]), String(u)).toMatch(/not found/);
    expect((await q(libHelper, `select delete_academy_file($1) p`, [id]))[0].p).toBe(path);
    expect(await su(`select 1 from academy_files where id=$1`, [id])).toHaveLength(0);
    expect(await su(`select 1 from audit_logs where entity_id=$1 and action='library.deleted'`, [id])).toHaveLength(1);
  });

  it("library staff can delete the stored file, students cannot", async () => {
    const f = await put();
    await q(s1, `delete from storage.objects where bucket_id='academy-library' and name=$1`, [f]);
    expect(await su(`select 1 from storage.objects where name=$1`, [f])).toHaveLength(1);
    await q(studentsHelper, `delete from storage.objects where bucket_id='academy-library' and name=$1`, [f]);
    expect(await su(`select 1 from storage.objects where name=$1`, [f])).toHaveLength(1);
    await q(otherOwner, `delete from storage.objects where bucket_id='academy-library' and name=$1`, [f]);
    expect(await su(`select 1 from storage.objects where name=$1`, [f])).toHaveLength(1);
    await q(libHelper, `delete from storage.objects where bucket_id='academy-library' and name=$1`, [f]);
    expect(await su(`select 1 from storage.objects where name=$1`, [f])).toHaveLength(0);
  });

  it("a course that still has files cannot be removed, so its files never become open to everyone", async () => {
    await expect(db.query(`delete from courses where id=$1`, [course])).rejects.toThrow(/foreign key|violates/);
  });

  it("the library's own limits hold: the same file cannot be registered twice", async () => {
    const path = await put();
    await add(owner, path, { title: "Once" });
    expect(await failure(owner, `select add_academy_file($1,'Twice','notes',null,null,$2,$3,1000,true)`, [academy, path, PDF])).toMatch(/duplicate|unique/);
  });
});

describe("the storage summary", () => {
  it("is for library staff only and says whether more can be uploaded", async () => {
    for (const u of [studentsHelper, teacher, s1, otherOwner, stranger]) expect(await failure(u, `select academy_storage($1)`, [academy]), String(u)).toMatch(/Not allowed/);
    const s = (await q(libHelper, `select academy_storage($1) s`, [academy]))[0].s;
    expect(Number(s.files)).toBeGreaterThanOrEqual(3);
    expect(s.can_upload).toBe(true);
    await su(`update academy_plans set storage_mb = 0 where code='starter'`);
    expect((await q(owner, `select academy_storage($1) s`, [academy]))[0].s.can_upload).toBe(false);
    await su(`update academy_plans set storage_mb = 1024 where code='starter'`);
  });
});
