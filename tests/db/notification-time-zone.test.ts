import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

// Migration 62: a time zone for each person's notices and emails. A person may only ever set their own, only a real zone name is kept,
// an empty value clears it, and changing it never touches the "emails on or off" choice.

let db: Db;
let aisha: string, bilal: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const msg = (p: Promise<unknown>) => p.then(() => "ok", (e: Error) => e.message);
const zoneOf = async (user: string) => (await su(`select time_zone from notification_prefs where user_id=$1`, [user]))[0]?.time_zone ?? null;

beforeAll(async () => {
  db = await createDb();
  [aisha, bilal] = await Promise.all(["aisha", "bilal"].map((n) => newUser(db, n)));
}, 120_000);

describe("set_notification_time_zone", () => {
  it("saves the signed-in person's own zone and nobody else's", async () => {
    await q(aisha, `select set_notification_time_zone('America/New_York')`);
    expect(await zoneOf(aisha)).toBe("America/New_York");
    expect(await zoneOf(bilal)).toBeNull();
  });

  it("changes the zone on a second save and keeps one row per person", async () => {
    await q(aisha, `select set_notification_time_zone('Europe/London')`);
    expect(await zoneOf(aisha)).toBe("Europe/London");
    expect((await su(`select count(*)::int n from notification_prefs where user_id=$1`, [aisha]))[0].n).toBe(1);
  });

  it("leaves the emails on or off choice alone", async () => {
    await q(bilal, `select set_email_notifications(false)`);
    await q(bilal, `select set_notification_time_zone('Asia/Karachi')`);
    const r = (await su(`select email_enabled, time_zone from notification_prefs where user_id=$1`, [bilal]))[0];
    expect(r).toEqual({ email_enabled: false, time_zone: "Asia/Karachi" });
    await q(bilal, `select set_email_notifications(true)`);
    expect(await zoneOf(bilal)).toBe("Asia/Karachi");
  });

  it("clears the zone when it is given empty", async () => {
    await q(aisha, `select set_notification_time_zone('')`);
    expect(await zoneOf(aisha)).toBeNull();
    await q(aisha, `select set_notification_time_zone('America/Chicago')`);
    await q(aisha, `select set_notification_time_zone(null)`);
    expect(await zoneOf(aisha)).toBeNull();
  });

  it("refuses a name that is not a real time zone", async () => {
    expect(await msg(q(aisha, `select set_notification_time_zone('Mars/Olympus_Mons')`))).toMatch(/not recognised/);
    expect(await msg(q(aisha, `select set_notification_time_zone('<script>')`))).toMatch(/not recognised|violates/);
    expect(await msg(q(aisha, `select set_notification_time_zone(repeat('a', 200))`))).toMatch(/not recognised|violates/);
    expect(await zoneOf(aisha)).toBeNull();
  });

  it("is closed to anyone who is not signed in", async () => {
    expect(await msg(q(null, `select set_notification_time_zone('Europe/Paris')`))).toMatch(/permission denied/);
  });

  it("cannot be written to the table directly", async () => {
    expect(await msg(q(aisha, `update notification_prefs set time_zone='Europe/Paris' where user_id=$1`, [aisha]))).toMatch(/permission denied/);
  });

  it("lets a person read only their own zone", async () => {
    await q(aisha, `select set_notification_time_zone('Europe/Dublin')`);
    const own = await q(aisha, `select user_id, time_zone from notification_prefs`);
    expect(own.map((r) => r.user_id)).toEqual([aisha]);
    expect(own[0].time_zone).toBe("Europe/Dublin");
  });
});
