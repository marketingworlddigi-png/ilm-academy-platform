import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 23: a free book can be viewed (not downloaded) by a visitor who is not signed in.
// Migration 30: the approved distribution permission is gone, so being published is the only gate in front of the
// access tier. Everything else still needs an account.

let db: Db;
let owner: string, reader: string;
let academy: string;
let freeOpen: string;      // free, published
let freeSecond: string;    // free, published, with its source record marked removed (must not matter)
let freeDraft: string;     // free, never published
let premium: string;       // premium, published
let academyOnly: string;   // academy tier, published

const can = (user: string | null, id: string, purpose: string) =>
  as(db, user, async () => (await db.query<{ ok: boolean }>(`select can_access_resource($1,$2) ok`, [id, purpose])).rows[0].ok);
const objects = (user: string | null) =>
  as(db, user, async () => (await db.query<{ name: string }>(`select name from storage.objects where bucket_id='resources-private'`)).rows.map((r) => r.name));

async function book(title: string, tier: string, publish = true) {
  const id = await as(db, owner, async () =>
    (await db.query<{ id: string }>(`insert into resources (academy_id,title,access_tier) values ($1,$2,$3) returning id`, [academy, title, tier])).rows[0].id);
  // No permission record is touched: a book is published by its owner with the record left at its default.
  if (publish) await as(db, owner, async () => { await db.exec(`update resources set status='published' where id='${id}'`); });
  await db.exec(`insert into storage.objects (bucket_id,name) values ('resources-private','${id}/book.pdf')`);
  return id;
}

beforeAll(async () => {
  db = await createDb();
  [owner, reader] = await Promise.all(["owner", "reader"].map((n) => newUser(db, n)));
  academy = await as(db, owner, async () => (await db.query<{ r: string }>(`select register_academy('Free Academy','free-academy') r`)).rows[0].r);
  await db.exec(`update academies set status='active'`);

  freeOpen = await book("Free open", "free");
  freeSecond = await book("Free second", "free");
  freeDraft = await book("Free draft", "free", false);
  premium = await book("Premium", "premium");
  academyOnly = await book("Academy only", "academy");
});

describe("a visitor who is not signed in", () => {
  it("may view a published free book that has no approved permission record", async () => {
    const p = (await db.query<{ permission_status: string }>(`select permission_status from copyright_permissions where resource_id=$1`, [freeOpen])).rows[0];
    expect(p.permission_status).toBe("not_reviewed");
    expect(await can(null, freeOpen, "view")).toBe(true);
    expect(await can(null, freeSecond, "view")).toBe(true);
  });

  it("may not download, even a free book", async () => {
    expect(await can(null, freeOpen, "download")).toBe(false);
  });

  it("may not view premium or academy-only books", async () => {
    expect(await can(null, premium, "view")).toBe(false);
    expect(await can(null, academyOnly, "view")).toBe(false);
  });

  it("is still stopped by publishing state", async () => {
    expect(await can(null, freeDraft, "view")).toBe(false);  // not published
  });

  it("cannot use the review purpose or an unknown purpose", async () => {
    expect(await can(null, freeOpen, "review")).toBe(false);
    expect(await can(null, freeOpen, "print")).toBe(false);
  });

  it("is not affected by the state of the optional source record, but loses access when the academy is suspended", async () => {
    await db.exec(`update copyright_permissions set permission_status='removed', expires_at=now()-interval '1 day' where resource_id='${freeSecond}'`);
    expect(await can(null, freeSecond, "view")).toBe(true);
    await db.exec(`update academies set status='suspended'`);
    expect(await can(null, freeOpen, "view")).toBe(false);
    await db.exec(`update academies set status='active'`);
    expect(await can(null, freeOpen, "view")).toBe(true);
  });

  it("loses access when the book is unpublished", async () => {
    await as(db, owner, async () => { await db.exec(`update resources set status='draft' where id='${freeSecond}'`); });
    expect(await can(null, freeSecond, "view")).toBe(false);
    await as(db, owner, async () => { await db.exec(`update resources set status='published' where id='${freeSecond}'`); });
    expect(await can(null, freeSecond, "view")).toBe(true);
  });
});

describe("a signed-in free account", () => {
  it("keeps working: free books view and download; premium and academy books still need a plan or membership", async () => {
    expect(await can(reader, freeOpen, "view")).toBe(true);
    expect(await can(reader, freeOpen, "download")).toBe(true);
    expect(await can(reader, premium, "view")).toBe(false);
    expect(await can(reader, premium, "download")).toBe(false);
    expect(await can(reader, academyOnly, "view")).toBe(false);
  });
});

describe("storage: the anonymous role reads only what the function allows", () => {
  it("sees the free books' files and nothing else", async () => {
    const names = await objects(null);
    expect(names).toEqual(expect.arrayContaining([`${freeOpen}/book.pdf`, `${freeSecond}/book.pdf`]));
    expect(names).not.toContain(`${premium}/book.pdf`);
    expect(names).not.toContain(`${academyOnly}/book.pdf`);
    expect(names).not.toContain(`${freeDraft}/book.pdf`);
  });

  it("the anonymous role cannot write to the bucket", async () => {
    await expect(as(db, null, async () => { await db.exec(`insert into storage.objects (bucket_id,name) values ('resources-private','${freeOpen}/evil.pdf')`); })).rejects.toThrow();
  });
});
