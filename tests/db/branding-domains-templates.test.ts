import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

let db: Db;
let owner: string, fullAdmin: string, feesHelper: string, teacher: string, student: string, otherOwner: string, platform: string;
let academy: string, other: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const plan = (academyId: string, code: string) =>
  su(`update academy_subscriptions set plan_id = (select id from academy_plans where code=$2) where academy_id=$1`, [academyId, code]);

const design = (o: Record<string, unknown> = {}) => {
  const d = {
    layout: "classic", language: null, heading: null, statement: null,
    signer_name: null, signer_title: null, signature_url: null,
    second_signer_name: null, second_signer_title: null, second_signature_url: null,
    seal_url: null, show_seal: true, footer_note: null, ...o,
  };
  return [d.layout, d.language, d.heading, d.statement, d.signer_name, d.signer_title, d.signature_url, d.second_signer_name, d.second_signer_title, d.second_signature_url, d.seal_url, d.show_seal, d.footer_note];
};
const SAVE = `select save_certificate_design($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`;
const save = (user: string | null, o: Record<string, unknown> = {}, ac = academy) => q(user, SAVE, [ac, ...design(o)]);

beforeAll(async () => {
  db = await createDb();
  [owner, fullAdmin, feesHelper, teacher, student, otherOwner, platform] = await Promise.all(
    ["owner", "fullAdmin", "feesHelper", "teacher", "student", "otherOwner", "platform"].map((n) => newUser(db, n)),
  );
  academy = (await q(owner, `select register_academy('Noor Academy','noor-academy') r`))[0].r;
  other = (await q(otherOwner, `select register_academy('Other Academy','other-academy') r`))[0].r;
  await db.exec(`update academies set status='active', city='Lahore', brand_color='#0e5a43' where slug in ('noor-academy','other-academy')`);
  await db.query(
    `insert into memberships (academy_id,user_id,role,scopes) values
       ($1,$2,'academy_admin',null), ($1,$3,'academy_admin',array['fees']), ($1,$4,'instructor',null), ($1,$5,'student',null)`,
    [academy, fullAdmin, feesHelper, teacher, student],
  );
  await su(`insert into platform_admins (user_id) values ($1)`, [platform]);
});

describe("plans", () => {
  it("offer the own-address feature on Growth and Scale only", async () => {
    const rows = await su(`select code, custom_domain from academy_plans order by sort_order`);
    expect(rows).toEqual([
      { code: "starter", custom_domain: false },
      { code: "growth", custom_domain: true },
      { code: "scale", custom_domain: true },
    ]);
  });
});

describe("app name", () => {
  it("is a short name the owner can set, 2 to 14 characters", async () => {
    await q(owner, `update academies set app_short_name='Noor' where id=$1`, [academy]);
    expect((await su(`select app_short_name from academies where id=$1`, [academy]))[0].app_short_name).toBe("Noor");
    expect(await failure(owner, `update academies set app_short_name='N' where id=$1`, [academy])).toMatch(/check constraint/);
    expect(await failure(owner, `update academies set app_short_name='ABCDEFGHIJKLMNO' where id=$1`, [academy])).toMatch(/check constraint/);
  });
});

describe("certificate design", () => {
  it("can be saved by the owner and by a full admin, and starts empty", async () => {
    expect(await q(owner, `select * from certificate_designs`)).toHaveLength(0);
    await save(owner, { layout: "formal", language: "ur-pk", heading: "Certificate of Completion", statement: "Has completed the course with distinction.",
      signer_name: "Mufti Ahmad", signer_title: "Principal", signature_url: "https://cdn.example.test/sign.png", seal_url: "https://cdn.example.test/seal.png", footer_note: "Registered with the board" });
    const row = (await q(owner, `select * from certificate_designs where academy_id=$1`, [academy]))[0];
    expect(row).toMatchObject({ layout: "formal", language: "ur-pk", heading: "Certificate of Completion", signer_name: "Mufti Ahmad", signer_title: "Principal",
      signature_url: "https://cdn.example.test/sign.png", show_seal: true, footer_note: "Registered with the board", second_signer_name: null });
    await save(fullAdmin, { layout: "minimal" });
    expect((await q(owner, `select layout, signer_name from certificate_designs`))[0]).toEqual({ layout: "minimal", signer_name: null });
  });

  it("turns blanks into nothing and keeps one row per academy", async () => {
    await save(owner, { layout: "", heading: "   ", signer_name: "  Qari Bilal  ", signer_title: "", footer_note: "" });
    const rows = await su(`select * from certificate_designs where academy_id=$1`, [academy]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ layout: "classic", heading: null, signer_name: "Qari Bilal", signer_title: null, footer_note: null });
  });

  it("keeps a second signer only after a first one", async () => {
    expect(await failure(owner, SAVE, [academy, ...design({ second_signer_name: "Nazim Sahib" })])).toMatch(/first signer before a second/);
    await save(owner, { signer_name: "Qari Bilal", second_signer_name: "Nazim Sahib", second_signer_title: "Director", second_signature_url: "https://cdn.example.test/s2.png" });
    expect((await su(`select second_signer_name, second_signer_title from certificate_designs where academy_id=$1`, [academy]))[0]).toEqual({ second_signer_name: "Nazim Sahib", second_signer_title: "Director" });
  });

  it("refuses unknown layouts and languages, over-long text and images that are not secure links", async () => {
    expect(await failure(owner, SAVE, [academy, ...design({ layout: "fancy" })])).toMatch(/three layouts/);
    expect(await failure(owner, SAVE, [academy, ...design({ language: "fr" })])).toMatch(/English, Urdu or Arabic/);
    expect(await failure(owner, SAVE, [academy, ...design({ heading: "ab" })])).toMatch(/3 to 80/);
    expect(await failure(owner, SAVE, [academy, ...design({ statement: "x".repeat(301) })])).toMatch(/300/);
    expect(await failure(owner, SAVE, [academy, ...design({ signer_name: "x" })])).toMatch(/2 to 80/);
    expect(await failure(owner, SAVE, [academy, ...design({ footer_note: "x".repeat(201) })])).toMatch(/200/);
    expect(await failure(owner, SAVE, [academy, ...design({ signature_url: "http://cdn.example.test/sign.png" })])).toMatch(/secure \(https\)/);
    expect(await failure(owner, SAVE, [academy, ...design({ seal_url: "javascript:alert(1)" })])).toMatch(/secure \(https\)/);
  });

  it("cannot be changed by anyone else, and is private to the academy's staff", async () => {
    for (const u of [feesHelper, teacher, student, otherOwner]) expect(await failure(u, SAVE, [academy, ...design()]), String(u)).toMatch(/Only the owner or an admin/);
    expect(await failure(null, SAVE, [academy, ...design()])).toMatch(/permission denied/);
    expect(await failure(owner, SAVE, [other, ...design()])).toMatch(/Only the owner or an admin/);
    await save(platform, { layout: "classic" });
    for (const u of [student, teacher, feesHelper, otherOwner]) expect(await q(u, `select * from certificate_designs`), String(u)).toHaveLength(0);
    expect(await q(owner, `select * from certificate_designs`)).toHaveLength(1);
    expect(await failure(owner, `insert into certificate_designs (academy_id) values ('${other}')`)).toMatch(/permission denied/);
    expect(await failure(owner, `update certificate_designs set layout='formal'`)).toMatch(/permission denied/);
  });
});

describe("certificate print", () => {
  let course: string;
  const code = "NOOR2026ABCD";
  beforeAll(async () => {
    course = (await su(`insert into courses (academy_id,slug,title,created_by) values ($1,'tajweed-1','Tajweed Level 1',$2) returning id`, [academy, owner]))[0].id;
    await su(`insert into certificates (code,user_id,course_id,academy_id,recipient_name,course_title,academy_name) values ($1,$2,$3,$4,'Ayesha Siddiqui','Tajweed Level 1','Noor Academy')`, [code, student, course, academy]);
  });

  it("shows the printed facts, the academy's look and the current design to anyone holding the code", async () => {
    await save(owner, { layout: "formal", signer_name: "Qari Bilal", signer_title: "Principal", seal_url: "https://cdn.example.test/seal.png", show_seal: false });
    const r = (await q(null, `select certificate_print($1) r`, [code]))[0].r;
    expect(r).toMatchObject({ code, name: "Ayesha Siddiqui", course: "Tajweed Level 1", academy: "Noor Academy", academy_slug: "noor-academy", brand_color: "#0e5a43", city: "Lahore" });
    expect(r.design).toMatchObject({ layout: "formal", signer_name: "Qari Bilal", signer_title: "Principal", seal_url: "https://cdn.example.test/seal.png", show_seal: false });
    expect(Object.keys(r).sort()).toEqual(["academy", "academy_slug", "accent_color", "brand_color", "city", "code", "course", "design", "hide_platform_brand", "issued_at", "logo_url", "name"].sort());
    expect(JSON.stringify(r)).not.toMatch(/user_id|email|@/);
  });

  it("accepts the code in any case and with spaces around it", async () => {
    expect((await q(student, `select certificate_print(' noor2026abcd ') r`))[0].r.code).toBe(code);
  });

  it("falls back to the classic layout when the academy has not designed one", async () => {
    await su(`delete from certificate_designs where academy_id=$1`, [academy]);
    const r = (await q(null, `select certificate_print($1) r`, [code]))[0].r;
    expect(r.design).toMatchObject({ layout: "classic", signer_name: null, show_seal: true, language: null });
  });

  it("returns nothing for a wrong, empty or withdrawn code", async () => {
    for (const c of ["NOSUCHCODE12", "", null]) expect((await q(null, `select certificate_print($1) r`, [c]))[0].r, String(c)).toBeNull();
    await su(`update certificates set revoked_at=now() where code=$1`, [code]);
    expect((await q(null, `select certificate_print($1) r`, [code]))[0].r).toBeNull();
    await su(`update certificates set revoked_at=null where code=$1`, [code]);
  });
});

describe("own web address", () => {
  const set = (user: string | null, host: string, ac = academy) => q(user, `select set_custom_domain($1,$2) r`, [ac, host]).then((r) => r[0].r);
  const state = (ac = academy) => su(`select * from academy_domains where academy_id=$1`, [ac]).then((r) => r[0]);

  it("is not on the Starter plan", async () => {
    await plan(academy, "starter");
    expect(await failure(owner, `select set_custom_domain($1,'learn.noor.test')`, [academy])).toMatch(/does not include your own web address/);
    expect(await q(owner, `select * from academy_domains`)).toHaveLength(0);
  });

  it("gives the academy the DNS record to add, on Growth", async () => {
    await plan(academy, "growth");
    const r = await set(owner, "learn.noor.test");
    expect(r).toMatchObject({ hostname: "learn.noor.test", status: "pending", txt_name: "_ilm-verify.learn.noor.test" });
    expect(r.verify_token).toMatch(/^ilm-verify-[0-9a-f]{32}$/);
    expect(r.txt_value).toBe(r.verify_token);
    const row = (await q(owner, `select hostname, status from academy_domains`))[0];
    expect(row).toEqual({ hostname: "learn.noor.test", status: "pending" });
  });

  it("changes nothing when asked for the same address again, and starts over for a new one", async () => {
    const first = await set(fullAdmin, "learn.noor.test");
    const again = await set(owner, "  LEARN.Noor.test.  ");
    expect(again.verify_token).toBe(first.verify_token);
    await su(`select record_domain_state($1,'verified')`, [academy]);
    expect((await set(owner, "learn.noor.test")).status).toBe("verified");
    const moved = await set(owner, "classes.noor.test");
    expect(moved).toMatchObject({ hostname: "classes.noor.test", status: "pending" });
    expect(moved.verify_token).not.toBe(first.verify_token);
    const row = await state();
    expect(row).toMatchObject({ hostname: "classes.noor.test", status: "pending", verified_at: null, activated_at: null, last_error: null });
    expect(await su(`select * from academy_domains where academy_id=$1`, [academy])).toHaveLength(1);
  });

  it("accepts only a plain address", async () => {
    for (const bad of ["https://learn.noor.test", "learn.noor.test/path", "localhost", "noor", "192.168.1.10", "a b.noor.test", "learn_x.noor.test", "-bad.noor.test", "learn..noor.test", "", "   ", ".noor.test", "noor.t", "noor.12"]) {
      expect(await failure(owner, `select set_custom_domain($1,$2)`, [academy, bad]), JSON.stringify(bad)).toMatch(/Enter only the address/);
    }
    expect(await failure(owner, `select set_custom_domain($1,$2)`, [academy, `${"a".repeat(64)}.noor.test`])).toMatch(/Enter only the address/);
    expect((await set(owner, "xn--mgbai9azgqp6j.xn--mgbai9azgqp6j")).hostname).toBe("xn--mgbai9azgqp6j.xn--mgbai9azgqp6j");
    // Two-letter endings are real addresses (.pk), and so are the ones with a registry label before them (.com.pk).
    for (const ok of ["noor.pk", "learn.noor.com.pk"]) expect((await set(owner, ok)).hostname).toBe(ok);
    await set(owner, "learn.noor.test");
  });

  it("belongs to one academy at a time", async () => {
    await plan(other, "growth");
    expect(await failure(otherOwner, `select set_custom_domain($1,'learn.noor.test')`, [other])).toMatch(/already connected to another academy/);
    expect(await failure(otherOwner, `select set_custom_domain($1,'LEARN.NOOR.TEST')`, [other])).toMatch(/already connected to another academy/);
    expect((await set(otherOwner, "classes.other.test", other)).status).toBe("pending");
  });

  it("is for the owner and full admins of an approved academy, and the platform team", async () => {
    for (const u of [feesHelper, teacher, student, otherOwner]) expect(await failure(u, `select set_custom_domain($1,'x.noor.test')`, [academy]), String(u)).toMatch(/Only the owner or an admin/);
    expect(await failure(null, `select set_custom_domain($1,'x.noor.test')`, [academy])).toMatch(/permission denied/);
    await su(`update academies set status='pending' where id=$1`, [academy]);
    expect(await failure(owner, `select set_custom_domain($1,'x.noor.test')`, [academy])).toMatch(/once your academy is approved/);
    await su(`update academies set status='active' where id=$1`, [academy]);
    await plan(academy, "starter");
    expect((await set(platform, "learn.noor.test")).hostname).toBe("learn.noor.test");
    await plan(academy, "growth");
  });

  it("is only seen by the academy's staff", async () => {
    expect(await q(owner, `select hostname from academy_domains`)).toEqual([{ hostname: "learn.noor.test" }]);
    for (const u of [student, teacher, feesHelper]) expect(await q(u, `select * from academy_domains`), String(u)).toHaveLength(0);
    expect(await q(otherOwner, `select hostname from academy_domains`)).toEqual([{ hostname: "classes.other.test" }]);
    expect(await failure(owner, `update academy_domains set status='active'`)).toMatch(/permission denied/);
    expect(await failure(owner, `insert into academy_domains (academy_id,hostname,verify_token) values ('${academy}','a.noor.test','ilm-verify-00000000000000000000000000000000')`)).toMatch(/permission denied/);
  });

  it("is verified and switched on only by the platform, never by the academy", async () => {
    expect(await failure(owner, `select record_domain_state($1,'active')`, [academy])).toMatch(/Only the platform/);
    expect(await failure(fullAdmin, `select record_domain_state($1,'verified')`, [academy])).toMatch(/Only the platform/);
    expect(await failure(null, `select record_domain_state($1,'active')`, [academy])).toMatch(/permission denied/);
    const priv = (await su(`select has_function_privilege('service_role','record_domain_state(uuid,text,text)','execute') s, has_function_privilege('anon','record_domain_state(uuid,text,text)','execute') a`))[0];
    expect(priv).toEqual({ s: true, a: false });
    expect((await state()).status).toBe("pending");
  });

  it("moves through the checks and records when and why", async () => {
    await su(`select record_domain_state($1,'pending','The TXT record was not found yet')`, [academy]);
    expect(await state()).toMatchObject({ status: "pending", last_error: "The TXT record was not found yet", verified_at: null });
    expect((await state()).checked_at).not.toBeNull();
    await su(`select record_domain_state($1,'verified')`, [academy]);
    expect(await state()).toMatchObject({ status: "verified", last_error: null, activated_at: null });
    expect((await state()).verified_at).not.toBeNull();
    await su(`select record_domain_state($1,'active')`, [academy]);
    const live = await state();
    expect(live.status).toBe("active");
    expect(live.activated_at).not.toBeNull();
    await su(`select record_domain_state($1,'failed','The certificate could not be issued')`, [academy]);
    expect(await state()).toMatchObject({ status: "failed", last_error: "The certificate could not be issued", activated_at: null, verified_at: null });
    await q(platform, `select record_domain_state($1,'active')`, [academy]);
    expect((await state()).status).toBe("active");
    expect(await failure(platform, `select record_domain_state($1,'live')`, [academy])).toMatch(/Unknown state/);
    expect(await failure(platform, `select record_domain_state($1,null)`, [academy])).toMatch(/Unknown state/);
    expect(await failure(platform, `select record_domain_state($1,'active')`, [stranger()])).toMatch(/no web address connected/);
  });

  it("turns a live address into its academy, for anyone, and nothing else", async () => {
    for (const u of [null, student]) {
      expect((await q(u, `select resolve_domain('learn.noor.test') r`))[0].r).toBe("noor-academy");
      expect((await q(u, `select resolve_domain(' Learn.NOOR.test ') r`))[0].r).toBe("noor-academy");
      expect((await q(u, `select academy_domain('noor-academy') r`))[0].r).toBe("learn.noor.test");
    }
    expect((await q(null, `select resolve_domain('unknown.noor.test') r`))[0].r).toBeNull();
    expect((await q(null, `select resolve_domain(null) r`))[0].r).toBeNull();
    expect((await q(null, `select resolve_domain('classes.other.test') r`))[0].r).toBeNull();
    expect((await q(null, `select academy_domain('other-academy') r`))[0].r).toBeNull();
  });

  it("stops resolving while the address is not live or the academy is not open", async () => {
    await su(`select record_domain_state($1,'verified')`, [academy]);
    expect((await q(null, `select resolve_domain('learn.noor.test') r`))[0].r).toBeNull();
    await su(`select record_domain_state($1,'active')`, [academy]);
    await su(`update academies set status='suspended' where id=$1`, [academy]);
    expect((await q(null, `select resolve_domain('learn.noor.test') r`))[0].r).toBeNull();
    expect((await q(null, `select academy_domain('noor-academy') r`))[0].r).toBeNull();
    await su(`update academies set status='active' where id=$1`, [academy]);
    expect((await q(null, `select resolve_domain('learn.noor.test') r`))[0].r).toBe("noor-academy");
  });

  it("can be removed by the academy's staff, and goes at once", async () => {
    for (const u of [feesHelper, teacher, student, otherOwner]) expect(await failure(u, `select remove_custom_domain($1)`, [academy]), String(u)).toMatch(/Only the owner or an admin/);
    await q(fullAdmin, `select remove_custom_domain($1)`, [academy]);
    expect(await su(`select * from academy_domains where academy_id=$1`, [academy])).toHaveLength(0);
    expect((await q(null, `select resolve_domain('learn.noor.test') r`))[0].r).toBeNull();
    await q(owner, `select remove_custom_domain($1)`, [academy]);
    const a = await su(`select action from audit_logs where academy_id=$1 and action like 'domain.%' order by created_at, id`, [academy]);
    expect(a.map((x) => x.action)).toEqual(expect.arrayContaining(["domain.set", "domain.verified", "domain.active", "domain.failed", "domain.removed"]));
  });

  it("frees the address for another academy once removed", async () => {
    expect((await set(otherOwner, "learn.noor.test", other)).hostname).toBe("learn.noor.test");
    expect((await q(null, `select resolve_domain('learn.noor.test') r`))[0].r).toBeNull();
  });
});

function stranger() { return "00000000-0000-0000-0000-00000000dead"; }

describe("course from a template", () => {
  const outline = [
    { title: "Letters and sounds", lessons: ["The Arabic alphabet", "Letters that sound alike"] },
    { title: "Joining letters", lessons: ["Joining two letters", "Joining words", "Practice reading"] },
  ];
  const make = (user: string | null, slug: string, o: unknown = outline, ac = academy, title = "Qaida and Nazra", summary: string | null = "Learn to read the Qur'an.") =>
    q(user, `select create_course_from_outline($1,$2,$3,$4,$5::jsonb) id`, [ac, title, slug, summary, JSON.stringify(o)]).then((r) => r[0].id as string);

  it("builds a draft course with its modules and lessons in order", async () => {
    await plan(academy, "growth");
    const id = await make(owner, "qaida-nazra");
    const c = (await su(`select * from courses where id=$1`, [id]))[0];
    expect(c).toMatchObject({ academy_id: academy, slug: "qaida-nazra", title: "Qaida and Nazra", summary: "Learn to read the Qur'an.", status: "draft", created_by: owner });
    const mods = await su(`select id, title, position from course_modules where course_id=$1 order by position`, [id]);
    expect(mods.map((m) => [m.title, m.position])).toEqual([["Letters and sounds", 0], ["Joining letters", 1]]);
    const les = await su(`select m.title mt, l.title, l.position from lessons l join course_modules m on m.id=l.module_id where l.course_id=$1 order by m.position, l.position`, [id]);
    expect(les.map((l) => [l.mt, l.title, l.position])).toEqual([
      ["Letters and sounds", "The Arabic alphabet", 0], ["Letters and sounds", "Letters that sound alike", 1],
      ["Joining letters", "Joining two letters", 0], ["Joining letters", "Joining words", 1], ["Joining letters", "Practice reading", 2],
    ]);
    const a = await su(`select details from audit_logs where action='course.from_template' and entity_id=$1`, [id]);
    expect(a[0].details).toEqual({ modules: 2, lessons: 5 });
  });

  it("is visible to the academy's staff in the course list, and a full admin can do it too", async () => {
    expect((await q(owner, `select slug from courses where slug='qaida-nazra'`))).toHaveLength(1);
    const id = await make(fullAdmin, "tajweed-basics", [{ title: "Rules", lessons: ["Noon sakin"] }], academy, "Tajweed basics", null);
    expect((await su(`select summary from courses where id=$1`, [id]))[0].summary).toBeNull();
  });

  it("works with Urdu and Arabic titles", async () => {
    const id = await make(owner, "urdu-arabic", [{ title: "قاعدہ", lessons: ["حروف تہجی", "الحروف الهجائية"] }], academy, "قاعدہ اور ناظرہ");
    expect((await su(`select title from courses where id=$1`, [id]))[0].title).toBe("قاعدہ اور ناظرہ");
    expect((await su(`select title from lessons where course_id=$1 order by position`, [id])).map((r) => r.title)).toEqual(["حروف تہجی", "الحروف الهجائية"]);
  });

  it("refuses a wrong address, title or summary", async () => {
    expect(await failure(owner, `select create_course_from_outline($1,'Good title','Bad Slug!',null,$2::jsonb)`, [academy, JSON.stringify(outline)])).toMatch(/web address can use lowercase/);
    expect(await failure(owner, `select create_course_from_outline($1,'ab','good-slug',null,$2::jsonb)`, [academy, JSON.stringify(outline)])).toMatch(/title must be 3 to 160/);
    expect(await failure(owner, `select create_course_from_outline($1,'Good title','good-slug',$3,$2::jsonb)`, [academy, JSON.stringify(outline), "x".repeat(301)])).toMatch(/summary can be up to 300/);
  });

  it("refuses an outline that is empty, the wrong shape or too large, and writes nothing", async () => {
    const before = (await su(`select count(*)::int n from courses`))[0].n;
    const bad: Array<[string, unknown, RegExp]> = [
      ["empty", [], /between 1 and 40 modules/],
      ["not an array", { title: "x" }, /between 1 and 40 modules/],
      ["too many modules", Array.from({ length: 41 }, (_, i) => ({ title: `Module ${i}`, lessons: ["Lesson"] })), /between 1 and 40 modules/],
      ["module title", [{ title: "x", lessons: ["Lesson"] }], /module needs a title/],
      ["module without lessons", [{ title: "Module", lessons: [] }], /between 1 and 60 lessons/],
      ["lessons not a list", [{ title: "Module", lessons: "Lesson" }], /between 1 and 60 lessons/],
      ["lesson title", [{ title: "Module", lessons: ["Fine lesson", "x"] }], /lesson needs a title/],
      ["lesson not text", [{ title: "Module", lessons: [42] }], /lesson needs a title/],
      ["too many lessons in a module", [{ title: "Module", lessons: Array.from({ length: 61 }, (_, i) => `Lesson ${i}`) }], /between 1 and 60 lessons/],
      ["too many lessons overall", Array.from({ length: 7 }, (_, m) => ({ title: `Module ${m}`, lessons: Array.from({ length: 60 }, (_, i) => `Lesson ${i}`) })), /up to 400 lessons/],
      ["bad second module", [{ title: "Fine module", lessons: ["Fine lesson"] }, { title: "Bad module", lessons: ["x"] }], /lesson needs a title/],
    ];
    for (const [name, o, re] of bad) {
      expect(await failure(owner, `select create_course_from_outline($1,'Good title','good-slug',null,$2::jsonb)`, [academy, JSON.stringify(o)]), name).toMatch(re);
    }
    expect((await su(`select count(*)::int n from courses`))[0].n).toBe(before);
    expect((await su(`select count(*)::int n from course_modules m join courses c on c.id=m.course_id where c.slug='good-slug'`))[0].n).toBe(0);
  });

  it("will not reuse an address, and takes the plan's course limit into account", async () => {
    expect(await failure(owner, `select create_course_from_outline($1,'Another','qaida-nazra',null,$2::jsonb)`, [academy, JSON.stringify(outline)])).toMatch(/already have a course with that web address/);
    await plan(academy, "starter");
    const used = (await su(`select count(*)::int n from courses where academy_id=$1 and deleted_at is null and status <> 'archived'`, [academy]))[0].n;
    for (let i = used; i < 5; i++) await make(owner, `filler-${i}`);
    expect(await failure(owner, `select create_course_from_outline($1,'One too many','one-too-many',null,$2::jsonb)`, [academy, JSON.stringify(outline)])).toMatch(/Your plan allows 5 courses/);
    expect((await su(`select count(*)::int n from courses where slug='one-too-many'`))[0].n).toBe(0);
  });

  it("is for the owner and full admins only", async () => {
    for (const u of [feesHelper, teacher, student, otherOwner]) expect(await failure(u, `select create_course_from_outline($1,'Sneaky','sneaky',null,$2::jsonb)`, [academy, JSON.stringify(outline)]), String(u)).toMatch(/Only the owner or an admin/);
    expect(await failure(null, `select create_course_from_outline($1,'Sneaky','sneaky',null,$2::jsonb)`, [academy, JSON.stringify(outline)])).toMatch(/permission denied/);
    expect(await failure(owner, `select create_course_from_outline($1,'Sneaky','sneaky',null,$2::jsonb)`, [other, JSON.stringify(outline)])).toMatch(/Only the owner or an admin/);
  });
});
