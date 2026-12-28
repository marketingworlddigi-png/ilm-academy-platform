import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 48: books and notes that live at a web link (Google Drive and the like) instead of in Supabase Storage.
// A link is a pointer: these tests prove who is SHOWN the address and what can be written, not what the other site does.

let db: Db;
let admin: string, owner: string, helper: string, teacher: string, student: string, outsider: string, buyer: string, otherOwner: string;
let academy: string, other: string, course: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];

const DRIVE = "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789/view";
const MB = 1048576;

/** A platform book, created by the academy owner as a draft (the way staff do it), optionally published and given a stored file. */
async function book(title: string, tier: string, o: { publish?: boolean; file?: boolean; academyId?: string | null } = {}) {
  const id = (await q(owner, `insert into resources (academy_id,title,access_tier) values ($1,$2,$3) returning id`, [o.academyId === undefined ? academy : o.academyId, title, tier]))[0].id as string;
  if (o.file) await su(`update resources set storage_path=$2 where id=$1`, [id, `${id}/book.pdf`]);
  if (o.publish) await su(`update resources set status='published' where id=$1`, [id]);
  return id;
}
const linkFor = async (user: string | null, id: string, purpose = "view") => (await q(user, `select resource_link_for($1,$2) u`, [id, purpose]))[0].u as string | null;
const row = async (id: string) => (await su(`select status, storage_path, has_external_file from resources where id=$1`, [id]))[0];

beforeAll(async () => {
  db = await createDb();
  [admin, owner, helper, teacher, student, outsider, buyer, otherOwner] = await Promise.all(
    ["admin", "owner", "helper", "teacher", "student", "outsider", "buyer", "otherOwner"].map((x) => newUser(db, x)),
  );
  await su(`insert into platform_admins (user_id) values ($1)`, [admin]);
  academy = (await q(owner, `select register_academy('Link Academy','link-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Link','other-link') r`))[0].r;
  await su(`update academies set status='active' where slug in ('link-academy','other-link')`);
  await su(
    `insert into memberships (academy_id,user_id,role,scopes) values ($1,$2,'academy_admin',array['classes']), ($1,$3,'instructor',null), ($1,$4,'student',null)`,
    [academy, helper, teacher, student],
  );
  course = (await su(`insert into courses (academy_id,slug,title,created_by) values ($1,'fiqh','Fiqh',$2) returning id`, [academy, owner]))[0].id;
});

describe("the address rule", () => {
  const ok = async (u: string | null) => (await su(`select is_external_link($1) r`, [u]))[0].r as boolean;

  it("accepts a plain https address of a public site", async () => {
    for (const u of [DRIVE, "https://example.org/books/a.pdf", "https://archive.org/details/x", "https://www.dropbox.com/s/abc/b.pdf?dl=0", "https://a.b.example.co.uk/x#p=3"]) {
      expect(await ok(u), u).toBe(true);
    }
  });

  it("refuses anything else", async () => {
    for (const u of [
      null, "", "http://example.org/a.pdf", "javascript:alert(1)", "ftp://example.org/a", "https://example.org", "https://me:pw@example.org/a",
      "https://example.org:8443/a", "https://example.org/a b", "https://localhost/a", "https://intranet/a", "https://127.0.0.1/a", "https://192.168.1.4/a",
      "https://[::1]/a", "https://printer.local/a", "https://nas.home/a", "https://example.org./a", "https://exa..mple.org/a", `https://example.org/${"a".repeat(2000)}`,
    ]) {
      expect(await ok(u), String(u).slice(0, 60)).toBe(false);
    }
  });
});

describe("a platform book at a link", () => {
  it("only a platform administrator can set or clear it", async () => {
    const id = await book("Locked", "free");
    for (const u of [owner, helper, student, outsider]) {
      expect(await failure(u, `select set_resource_link($1,$2)`, [id, DRIVE]), String(u)).toMatch(/platform administrator/);
      expect(await failure(u, `select clear_resource_link($1)`, [id]), String(u)).toMatch(/platform administrator/);
    }
    expect(await failure(null, `select set_resource_link($1,$2)`, [id, DRIVE])).toMatch(/permission denied|Sign in/);
    expect((await row(id)).has_external_file).toBe(false);
  });

  it("refuses an address that is not usable, and a resource that does not exist", async () => {
    const id = await book("Bad address", "free");
    for (const u of ["http://example.org/a.pdf", "https://example.org:81/a", "javascript:1", "https://localhost/a", "  "]) {
      expect(await failure(admin, `select set_resource_link($1,$2)`, [id, u]), u).toMatch(/not a usable link/);
    }
    expect(await failure(admin, `select set_resource_link($1,$2)`, [crypto.randomUUID(), DRIVE])).toMatch(/not found/);
    expect((await row(id)).has_external_file).toBe(false);
  });

  it("setting a link replaces an uploaded file and hands back its path, once", async () => {
    const id = await book("Was an upload", "free", { file: true });
    expect((await q(admin, `select set_resource_link($1,$2) p`, [id, DRIVE]))[0].p).toBe(`${id}/book.pdf`);
    expect(await row(id)).toMatchObject({ storage_path: null, has_external_file: true });
    // Setting it again changes the address and finds no stored file left to delete.
    expect((await q(admin, `select set_resource_link($1,$2) p`, [id, "https://example.org/b.pdf"]))[0].p).toBeNull();
    expect((await q(admin, `select url from resource_links where resource_id=$1`, [id]))[0].url).toBe("https://example.org/b.pdf");
  });

  it("has an uploaded file or a link, never both", async () => {
    const id = await book("Exclusive", "free");
    await q(admin, `select set_resource_link($1,$2)`, [id, DRIVE]);
    expect(await failure(admin, `update resources set storage_path='${id}/x.pdf' where id='${id}'`)).toMatch(/resources_one_main_source|check/);
    // Swapping in an upload goes through the clear function, in one step, and keeps a published book published.
    await su(`update resources set status='published' where id=$1`, [id]);
    expect((await q(admin, `select clear_resource_link($1,$2) r`, [id, `${id}/new.pdf`]))[0].r).toBe(false);
    expect(await row(id)).toMatchObject({ status: "published", storage_path: `${id}/new.pdf`, has_external_file: false });
    expect(await su(`select 1 from resource_links where resource_id=$1`, [id])).toHaveLength(0);
  });

  it("clearing the link of a published book takes it back to a draft, a draft stays a draft", async () => {
    const pub = await book("Published link", "free", { publish: true });
    await q(admin, `select set_resource_link($1,$2)`, [pub, DRIVE]);
    expect((await q(admin, `select clear_resource_link($1) r`, [pub]))[0].r).toBe(true);
    expect(await row(pub)).toMatchObject({ status: "draft", has_external_file: false });
    const draft = await book("Draft link", "free");
    await q(admin, `select set_resource_link($1,$2)`, [draft, DRIVE]);
    expect((await q(admin, `select clear_resource_link($1) r`, [draft]))[0].r).toBe(false);
    expect(await row(draft)).toMatchObject({ status: "draft", has_external_file: false });
    // Nothing to clear is not an error.
    expect((await q(admin, `select clear_resource_link($1) r`, [draft]))[0].r).toBe(false);
  });

  it("nobody but a platform administrator can read the address from the table, and the flag cannot be flipped by hand", async () => {
    const id = await book("Table access", "free", { publish: true });
    await q(admin, `select set_resource_link($1,$2)`, [id, DRIVE]);
    expect(await q(admin, `select url from resource_links`)).not.toHaveLength(0);
    for (const u of [owner, helper, student, outsider]) expect(await q(u, `select url from resource_links`), String(u)).toHaveLength(0);
    expect(await failure(null, `select url from resource_links`)).toMatch(/permission denied/);
    for (const u of [owner, admin]) {
      expect(await failure(u, `insert into resource_links (resource_id,url) values ('${id}','${DRIVE}')`), String(u)).toMatch(/permission denied/);
      expect(await failure(u, `update resource_links set url='https://example.org/x' where resource_id='${id}'`), String(u)).toMatch(/permission denied/);
    }
    // The academy owner may edit their own academy's resource rows, but not the link flag.
    const mine = await book("Flag guard", "free");
    expect(await failure(owner, `update resources set has_external_file=true where id='${mine}'`)).toMatch(/only by setting or clearing/);
    expect(await failure(owner, `update resources set title='Still editable' where id='${mine}'`)).toBeNull();
    expect(await failure(owner, `insert into resources (academy_id,title,has_external_file) values ('${academy}','Born linked',true)`)).toMatch(/only by setting or clearing/);
    expect((await row(mine)).has_external_file).toBe(false);
  });

  it("is audited with the host, not the whole address", async () => {
    const id = await book("Audited", "free");
    await q(admin, `select set_resource_link($1,$2)`, [id, DRIVE]);
    await q(admin, `select clear_resource_link($1)`, [id]);
    const rows = await su(`select action, details from audit_logs where entity_type='resource' and entity_id=$1 and action like 'resource.link_%' order by id`, [id]);
    expect(rows.map((r) => r.action)).toEqual(["resource.link_set", "resource.link_cleared"]);
    expect(rows[0].details).toMatchObject({ host: "drive.google.com", replaced_upload: false });
    expect(JSON.stringify(rows)).not.toContain("1AbCdEfGhIj");
  });
});

describe("who is shown a platform book's address", () => {
  let free: string, premium: string, academyOnly: string, draftFree: string;

  beforeAll(async () => {
    free = await book("Free link", "free", { publish: true });
    premium = await book("Premium link", "premium", { publish: true });
    academyOnly = await book("Academy link", "academy", { publish: true });
    draftFree = await book("Draft link", "free");
    for (const id of [free, premium, academyOnly, draftFree]) await q(admin, `select set_resource_link($1,$2)`, [id, `https://example.org/${id}.pdf`]);
    await su(`insert into entitlements (user_id,scope,scope_id,source) values ($1,'resource',$2,'manual_grant')`, [buyer, premium]);
  });

  it("a free published book's address is shown to a visitor to read, but is not handed out for download", async () => {
    expect(await linkFor(null, free, "view")).toBe(`https://example.org/${free}.pdf`);
    expect(await linkFor(null, free, "download")).toBeNull();
    expect(await linkFor(outsider, free, "download")).toBe(`https://example.org/${free}.pdf`);
  });

  it("a premium book's address is shown only to someone with the entitlement", async () => {
    expect(await linkFor(null, premium)).toBeNull();
    expect(await linkFor(outsider, premium)).toBeNull();
    expect(await linkFor(buyer, premium)).toBe(`https://example.org/${premium}.pdf`);
  });

  it("an academy-only book's address is shown to the academy's members and no one else", async () => {
    expect(await linkFor(null, academyOnly)).toBeNull();
    expect(await linkFor(outsider, academyOnly)).toBeNull();
    expect(await linkFor(otherOwner, academyOnly)).toBeNull();
    expect(await linkFor(student, academyOnly)).toBe(`https://example.org/${academyOnly}.pdf`);
    expect(await linkFor(teacher, academyOnly)).toBe(`https://example.org/${academyOnly}.pdf`);
  });

  it("a draft's address is not shown to the public, only to staff who review it", async () => {
    expect(await linkFor(null, draftFree)).toBeNull();
    expect(await linkFor(outsider, draftFree)).toBeNull();
    expect(await linkFor(outsider, draftFree, "review")).toBeNull();
    expect(await linkFor(admin, draftFree, "review")).toBe(`https://example.org/${draftFree}.pdf`);
    expect(await linkFor(owner, draftFree, "review")).toBe(`https://example.org/${draftFree}.pdf`);
  });

  it("a book with no link, an unknown purpose and a deleted book give nothing", async () => {
    const plain = await book("Plain upload", "free", { publish: true, file: true });
    expect(await linkFor(outsider, plain)).toBeNull();
    expect(await linkFor(outsider, free, "everything")).toBeNull();
    await su(`update resources set deleted_at=now() where id=$1`, [free]);
    expect(await linkFor(outsider, free)).toBeNull();
  });

  it("the public flag is readable by a visitor and says nothing about the address", async () => {
    const id = await book("Flag only", "free", { publish: true });
    await q(admin, `select set_resource_link($1,$2)`, [id, DRIVE]);
    const r = (await q(null, `select has_external_file, storage_path from resources where id=$1`, [id]))[0];
    expect(r.has_external_file).toBe(true);
  });
});

describe("a link in an academy's class library", () => {
  const add = (user: string | null, o: Partial<{ academy: string; title: string; kind: string; desc: string | null; course: string | null; url: string; rights: boolean }> = {}) =>
    q(user, `select add_academy_link($1,$2,$3,$4,$5,$6,$7) r`, [o.academy ?? academy, o.title ?? "Fiqh notes", o.kind ?? "notes", o.desc ?? null, o.course ?? null, o.url ?? DRIVE, o.rights ?? true])
      .then((r) => r[0].r as string);
  const mine = (user: string | null, acad = academy) => q(user, `select * from my_library($1)`, [acad]);

  it("only library staff can add one", async () => {
    for (const u of [teacher, student, outsider, otherOwner]) expect(await failure(u, `select add_academy_link($1,'X','notes',null,null,$2,true)`, [academy, DRIVE]), String(u)).toMatch(/cannot add files/);
    expect(await failure(null, `select add_academy_link($1,'X','notes',null,null,$2,true)`, [academy, DRIVE])).toMatch(/permission denied|Sign in/);
    const id = await add(helper, { title: "From the helper" });
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(await add(owner, { title: "From the owner", kind: "book" })).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("is stored as a link: no file, no type, no size, and the rights box is recorded", async () => {
    const id = await add(owner, { title: "Stored as a link" });
    const f = (await su(`select file_path, mime_type, size_bytes, external_url, rights_confirmed_at, uploaded_by from academy_files where id=$1`, [id]))[0];
    expect(f).toMatchObject({ file_path: null, mime_type: null, size_bytes: null, external_url: DRIVE, uploaded_by: owner });
    expect(f.rights_confirmed_at).not.toBeNull();
  });

  it("is refused without the rights box, a bad title, a bad kind, a bad address, or someone else's course", async () => {
    expect(await failure(owner, `select add_academy_link($1,'T','notes',null,null,$2,false)`, [academy, DRIVE])).toMatch(/Confirm that your academy/);
    expect(await failure(owner, `select add_academy_link($1,'  ','notes',null,null,$2,true)`, [academy, DRIVE])).toMatch(/title/);
    expect(await failure(owner, `select add_academy_link($1,'T','video',null,null,$2,true)`, [academy, DRIVE])).toMatch(/kind/);
    for (const u of ["http://example.org/a.pdf", "https://localhost/a", "https://example.org:99/a", "javascript:1", ""]) {
      expect(await failure(owner, `select add_academy_link($1,'T','notes',null,null,$2,true)`, [academy, u]), u).toMatch(/not a usable link/);
    }
    const foreign = (await su(`insert into courses (academy_id,slug,title,created_by) values ($1,'their-course','Their course',$2) returning id`, [other, otherOwner]))[0].id;
    expect(await failure(owner, `select add_academy_link($1,'T','notes',null,$2,$3,true)`, [academy, foreign, DRIVE])).toMatch(/does not belong/);
  });

  it("a student sees it in their library with its address, and the file columns are empty", async () => {
    const id = await add(owner, { title: "Student can open" });
    const r = (await mine(student)).find((x) => x.id === id);
    expect(r).toMatchObject({ title: "Student can open", external_url: DRIVE, file_path: null, mime_type: null, size_bytes: null });
    expect((await mine(teacher)).some((x) => x.id === id)).toBe(true);
  });

  it("is not shown to another academy's people, a stranger, or a student when it is switched off", async () => {
    const id = await add(owner, { title: "Private to us" });
    expect((await mine(outsider)).some((x) => x.id === id)).toBe(false);
    expect((await mine(otherOwner)).some((x) => x.id === id)).toBe(false);
    expect((await mine(otherOwner, other)).some((x) => x.id === id)).toBe(false);
    await q(owner, `select update_academy_file($1,'Private to us','notes',null,null,false)`, [id]);
    expect((await mine(student)).some((x) => x.id === id)).toBe(false);
    expect((await q(owner, `select * from academy_library($1)`, [academy])).find((x) => x.id === id)).toMatchObject({ is_visible: false, external_url: DRIVE });
  });

  it("a link for one course is shown only to its enrolled students", async () => {
    const id = await add(owner, { title: "Fiqh only", course });
    expect((await mine(student)).some((x) => x.id === id)).toBe(false);
    expect((await mine(teacher)).some((x) => x.id === id)).toBe(true);
    await su(`insert into enrollments (course_id,user_id) values ($1,$2)`, [course, student]);
    expect((await mine(student)).some((x) => x.id === id)).toBe(true);
    await su(`delete from enrollments where course_id=$1 and user_id=$2`, [course, student]);
  });

  it("staff can change its details, and delete it, which hands back no stored path", async () => {
    const id = await add(owner, { title: "Before" });
    await q(helper, `select update_academy_file($1,'After','book','Updated',null,true)`, [id]);
    expect((await su(`select title, kind, description, external_url from academy_files where id=$1`, [id]))[0]).toMatchObject({ title: "After", kind: "book", description: "Updated", external_url: DRIVE });
    expect(await failure(student, `select delete_academy_file($1)`, [id])).toMatch(/not found/);
    expect((await q(helper, `select delete_academy_file($1) p`, [id]))[0].p).toBeNull();
    expect(await su(`select 1 from academy_files where id=$1`, [id])).toHaveLength(0);
    const log = await su(`select action from audit_logs where entity_id=$1 order by id`, [id]);
    expect(log.map((r) => r.action)).toEqual(["library.link_added", "library.updated", "library.deleted"]);
  });

  it("uses no storage, but still counts towards the item limit", async () => {
    const before = (await q(owner, `select academy_storage($1) s`, [academy]))[0].s;
    await add(owner, { title: "Costs nothing" });
    const after = (await q(owner, `select academy_storage($1) s`, [academy]))[0].s;
    expect(Number(after.library_bytes)).toBe(Number(before.library_bytes));
    expect(Number(after.files)).toBe(Number(before.files) + 1);
    // The 2,000-item limit.
    const total = Number(after.files);
    await su(
      `insert into academy_files (academy_id,title,kind,external_url,rights_confirmed_at)
       select $1, 'Filler ' || g, 'notes', 'https://example.org/f' || g, now() from generate_series(1, $2::int) g`,
      [academy, 2000 - total],
    );
    expect(await failure(owner, `select add_academy_link($1,'One too many','notes',null,null,$2,true)`, [academy, DRIVE])).toMatch(/2,000 files/);
    await su(`delete from academy_files where title like 'Filler %'`);
  });

  it("is blocked when the subscription has lapsed or the plan has no library, but not when storage is full", async () => {
    await su(`update academy_plans set storage_mb = 0 where code='starter'`);
    expect(await failure(owner, `select add_academy_link($1,'T','notes',null,null,$2,true)`, [academy, DRIVE])).toMatch(/does not include a class library/);
    expect((await q(owner, `select academy_storage($1) s`, [academy]))[0].s.can_link).toBe(false);
    // Allowance full (a 1 MB plan with a 2 MB file stored) stops uploads, but a link needs no room.
    await su(`update academy_plans set storage_mb = 1 where code='starter'`);
    await su(`insert into academy_files (academy_id,title,kind,file_path,mime_type,size_bytes,rights_confirmed_at) values ($1,'Big','notes',$2,'application/pdf',$3,now())`,
      [academy, `${academy}/${crypto.randomUUID()}.pdf`, 2 * MB]);
    const s = (await q(owner, `select academy_storage($1) s`, [academy]))[0].s;
    expect(s.can_upload).toBe(false);
    expect(s.can_link).toBe(true);
    expect(await add(owner, { title: "Fits even when full" })).toMatch(/^[0-9a-f-]{36}$/);
    await su(`delete from academy_files where title='Big'`);
    await su(`update academy_plans set storage_mb = 1024 where code='starter'`);
    await su(`update academy_subscriptions set status='active', paid_through = now() - interval '30 days' where academy_id=$1`, [academy]);
    expect(await failure(owner, `select add_academy_link($1,'T','notes',null,null,$2,true)`, [academy, DRIVE])).toMatch(/subscription has lapsed/);
    expect((await q(owner, `select academy_storage($1) s`, [academy]))[0].s.can_link).toBe(false);
    // Reading never stops.
    expect((await mine(student)).length).toBeGreaterThan(0);
    await su(`update academy_subscriptions set status='trialing', paid_through=null, trial_ends_at = now() + interval '10 days' where academy_id=$1`, [academy]);
    expect((await q(owner, `select academy_storage($1) s`, [academy]))[0].s.can_link).toBe(true);
  });

  it("the table never holds a row that is both a file and a link, or neither", async () => {
    const both = `insert into academy_files (academy_id,title,kind,file_path,mime_type,size_bytes,external_url,rights_confirmed_at) values ('${academy}','Both','notes','${academy}/${crypto.randomUUID()}.pdf','application/pdf',10,'${DRIVE}',now())`;
    const neither = `insert into academy_files (academy_id,title,kind,rights_confirmed_at) values ('${academy}','Neither','notes',now())`;
    const halfFile = `insert into academy_files (academy_id,title,kind,file_path,rights_confirmed_at) values ('${academy}','Half','notes','${academy}/${crypto.randomUUID()}.pdf',now())`;
    const badUrl = `insert into academy_files (academy_id,title,kind,external_url,rights_confirmed_at) values ('${academy}','Bad','notes','http://example.org/a',now())`;
    const suFails = async (sql: string) => { try { await su(sql); return "inserted"; } catch (e) { return (e as Error).message; } };
    for (const sql of [both, neither, halfFile, badUrl]) expect(await suFails(sql), sql.slice(60, 120)).toMatch(/check constraint/);
  });

  it("uploaded files still work exactly as before", async () => {
    const p = `${academy}/${crypto.randomUUID()}.pdf`;
    await su(`insert into storage.objects (bucket_id,name) values ('academy-library',$1)`, [p]);
    const id = (await q(owner, `select add_academy_file($1,'Upload','notes',null,null,$2,'application/pdf',$3,true) r`, [academy, p, 2 * MB]))[0].r;
    const r = (await mine(student)).find((x) => x.id === id);
    expect(r).toMatchObject({ file_path: p, mime_type: "application/pdf", external_url: null });
    expect(Number(r.size_bytes)).toBe(2 * MB);
    expect((await q(owner, `select delete_academy_file($1) p`, [id]))[0].p).toBe(p);
  });
});
