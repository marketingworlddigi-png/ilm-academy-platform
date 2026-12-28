import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, denied, newUser, type Db } from "./harness";

let db: Db;
let admin: string, owner: string, other: string;
let academy: string, res: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const listed = async () => (await q(null, `select id from resources where id=$1`, [res])).length === 1;
const setPermission = (set: string) => q(admin, `update copyright_permissions set ${set} where resource_id=$1`, [res]);

beforeAll(async () => {
  db = await createDb();
  [admin, owner, other] = await Promise.all(["admin", "owner", "other"].map((n) => newUser(db, n)));
  await db.query(`insert into platform_admins (user_id) values ($1)`, [admin]);
  academy = await as(db, owner, async () => (await db.query<{ r: string }>(`select register_academy('Academy One','academy-one') r`)).rows[0].r);
  await db.exec(`update academies set status='active'`);
  res = (await q(admin, `insert into resources (title,access_tier) values ('Darse Nizami Notes','free') returning id`))[0].id;
});

// Migration 30: the approved distribution permission is no longer required. Listing follows the published status only.
describe("public listing follows the published status", () => {
  it("a draft is not listed", async () => {
    expect(await listed()).toBe(false);
  });

  it("publishing lists it to anonymous visitors, with no approved permission", async () => {
    expect((await q(admin, `select permission_status from copyright_permissions where resource_id=$1`, [res]))[0].permission_status).toBe("not_reviewed");
    await q(admin, `update resources set status='published' where id=$1`, [res]);
    expect(await listed()).toBe(true);
  });

  it.each(["draft", "archived"])("moving it to '%s' delists it, while admins still see it", async (status) => {
    await q(admin, `update resources set status='${status}' where id=$1`, [res]);
    expect(await listed()).toBe(false);
    expect(await q(admin, `select id from resources where id=$1`, [res])).toHaveLength(1);
    await q(admin, `update resources set status='published' where id=$1`, [res]);
    expect(await listed()).toBe(true);
  });

  it("the state of the optional source record no longer matters: removed, rejected or expired still lists", async () => {
    for (const set of [`permission_status='removed'`, `permission_status='rejected'`, `expires_at = now() - interval '1 day'`]) {
      await setPermission(set);
      expect(await listed()).toBe(true);
    }
    await setPermission(`permission_status='not_reviewed', expires_at = null`);
  });

  it("the old permission function and publish guard are gone", async () => {
    const fn = await db.query(`select 1 from pg_proc where proname in ('resource_permission_valid','resources_publish_guard')`);
    expect(fn.rows).toHaveLength(0);
  });

  it("anonymous users still cannot read the source record itself", async () => {
    expect(await denied(db, null, `select * from copyright_permissions`)).toBe(true);
  });
});

describe("uploads: replacement policies", () => {
  it("covers: only a super admin can replace; evidence: only the owning staff or admin", async () => {
    const cover = `${res}/cover.jpg`;
    await db.exec(`insert into storage.objects (bucket_id,name) values ('covers-public','${cover}')`);
    expect(await q(admin, `update storage.objects set name=name where bucket_id='covers-public' and name=$1 returning id`, [cover])).toHaveLength(1);
    expect(await q(owner, `update storage.objects set name=name where bucket_id='covers-public' and name=$1 returning id`, [cover])).toHaveLength(0);

    // evidence for a resource owned by the academy
    const owned = (await q(owner, `insert into resources (academy_id,title) values ($1,'Academy Book') returning id`, [academy]))[0].id;
    const ev = `${owned}/evidence.pdf`;
    await db.exec(`insert into storage.objects (bucket_id,name) values ('copyright-evidence','${ev}')`);
    expect(await q(owner, `update storage.objects set name=name where bucket_id='copyright-evidence' and name=$1 returning id`, [ev])).toHaveLength(1);
    expect(await q(other, `update storage.objects set name=name where bucket_id='copyright-evidence' and name=$1 returning id`, [ev])).toHaveLength(0);
  });

  it("soft delete hides a resource from admins and the public, keeping the row", async () => {
    const r = (await q(admin, `insert into resources (title) values ('To delete') returning id`))[0].id;
    // a direct UPDATE is rejected by RLS (the new row would not pass the SELECT policy); the function is the path
    expect(await denied(db, admin, `update resources set deleted_at=now() where id='${r}'`)).toBe(true);
    expect(await denied(db, other, `select soft_delete_resource('${r}')`)).toBe(true);
    expect((await q(admin, `select soft_delete_resource($1) ok`, [r]))[0].ok).toBe(true);
    expect((await q(admin, `select soft_delete_resource($1) ok`, [r]))[0].ok).toBe(false);
    expect(await q(admin, `select id from resources where id=$1`, [r])).toHaveLength(0);
    expect((await db.query(`select count(*)::int n from resources where id=$1`, [r])).rows[0]).toMatchObject({ n: 1 });
  });

  it("cover_path is stored on the resource", async () => {
    await q(admin, `update resources set cover_path=$2 where id=$1`, [res, `${res}/cover.jpg`]);
    expect((await q(admin, `select cover_path from resources where id=$1`, [res]))[0].cover_path).toBe(`${res}/cover.jpg`);
  });
});

describe("public_resource_info", () => {
  it("is empty for a draft, and once listed shows the optional licence notes with reading and download on", async () => {
    const r = (await q(admin, `insert into resources (title,access_tier) values ('Info test','free') returning id`))[0].id;
    expect(await q(null, `select * from public_resource_info($1)`, [r])).toHaveLength(0);
    await q(admin, `update copyright_permissions set license_type='open_license', evidence_reference='CC BY', attribution_text='Courtesy of X' where resource_id=$1`, [r]);
    expect(await q(null, `select * from public_resource_info($1)`, [r])).toHaveLength(0); // still draft
    await q(admin, `update resources set status='published' where id=$1`, [r]);
    const rows = await q(null, `select * from public_resource_info($1)`, [r]);
    expect(rows).toEqual([{ attribution_text: "Courtesy of X", license_type: "open_license", allow_online_view: true, allow_download: true }]);
  });

  it("a published book with no notes still returns a row (licence unknown, no attribution)", async () => {
    const r = (await q(admin, `insert into resources (title,access_tier,status) values ('No notes','free','published') returning id`))[0].id;
    expect(await q(null, `select * from public_resource_info($1)`, [r])).toEqual([{ attribution_text: null, license_type: "unknown", allow_online_view: true, allow_download: true }]);
  });

  it("unpublishing hides it again", async () => {
    const r = (await q(admin, `insert into resources (title,access_tier,status) values ('Gone again','free','published') returning id`))[0].id;
    expect(await q(null, `select * from public_resource_info($1)`, [r])).toHaveLength(1);
    await q(admin, `update resources set status='draft' where id=$1`, [r]);
    expect(await q(null, `select * from public_resource_info($1)`, [r])).toHaveLength(0);
  });
});
