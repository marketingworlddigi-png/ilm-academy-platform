import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, newUser, type Db } from "./harness";

let db: Db;
let owner: string, student: string, otherStudent: string;
let academy: string;
let today: string;

const q = async (user: string | null, sql: string, params: unknown[] = []) => as(db, user, async () => (await db.query(sql, params)).rows as any[]);
const failure = async (user: string | null, sql: string, params: unknown[] = []): Promise<string | null> => {
  try { await q(user, sql, params); return null; } catch (e) { return (e as Error).message; }
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as any[];
const row = async (sql: string, params: unknown[] = []) => (await su(sql, params))[0];
/** Runs as the server does when it holds the service key. */
const svc = async (sql: string, params: unknown[] = []) => {
  await db.exec(`set role service_role`);
  try { return (await db.query(sql, params)).rows as any[]; } finally { await db.exec(`reset role`); }
};
const tidy = async () => (await svc(`select tidy_payment_attempts() r`))[0].r as { expired: number; attempts_removed: number; messages_removed: number };

let titleNo = 0;
const newFee = async (who: string, amount = 100000) => {
  const title = `Tuition ${++titleNo}`;
  await q(owner, `select create_fees(p_academy=>$1,p_title=>$2,p_amount_paisa=>$3,p_due_on=>$4,p_students=>array[$5]::uuid[])`, [academy, title, amount, today, who]);
  return (await row(`select id from student_fees where student_id=$1 and title=$2`, [who, title])).id as string;
};
/** Writes an attempt directly, with the status and age a test needs. */
const attempt = async (o: { who?: string; status?: string; ageDays?: number; amount?: number; fee?: string } = {}) => {
  const who = o.who ?? student;
  const fee = o.fee ?? (await newFee(who, o.amount ?? 100000));
  const r = await row(
    `insert into payment_intents (academy_id,fee_id,student_id,amount_paisa,provider,mode,status,created_at)
     values ($1,$2,$3,$4,'sandbox','test',$5, now() - ($6 || ' days')::interval) returning id`,
    [academy, fee, who, o.amount ?? 100000, o.status ?? "created", String(o.ageDays ?? 0)],
  );
  return r.id as string;
};
const statusOf = async (id: string) => (await row(`select status from payment_intents where id=$1`, [id]))?.status as string | undefined;
let seq = 0;
const message = async (o: { intent?: string | null; ageDays: number }) => {
  const r = await row(
    `insert into payment_events (academy_id,provider,event_id,intent_id,type,outcome,received_at)
     values ($1,'sandbox',$2,$3,'paid','received', now() - ($4 || ' days')::interval) returning id`,
    [academy, `evt_hk_${++seq}`, o.intent ?? null, String(o.ageDays)],
  );
  return r.id as number;
};
const messageExists = async (id: number) => (await su(`select 1 from payment_events where id=$1`, [id])).length === 1;

beforeAll(async () => {
  db = await createDb();
  [owner, student, otherStudent] = await Promise.all(["owner", "student", "otherStudent"].map((n) => newUser(db, n)));
  academy = (await q(owner, `select register_academy('Tidy Academy','tidy-academy') r`))[0].r;
  await db.exec(`update academies set status='active'`);
  await db.query(`insert into memberships (academy_id,user_id,role,scopes) values ($1,$2,'student',null), ($1,$3,'student',null)`, [academy, student, otherStudent]);
  await q(owner, `select save_gateway($1,'sandbox',true,'test','shop-1')`, [academy]);
  today = (await su(`select local_today()::text d`))[0].d;
});

describe("who may run it", () => {
  it("is for the server only", async () => {
    for (const u of [null, student, owner]) expect(await failure(u, `select tidy_payment_attempts()`), String(u)).toMatch(/permission denied/);
    expect(await tidy()).toEqual({ expired: 0, attempts_removed: 0, messages_removed: 0 });
  });

  it("passes the check query printed in docs/DATABASE_MIGRATIONS.md", async () => {
    const r = await row(`
      select
        (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'tidy_payment_attempts') as m47_function,
        (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'tidy_payment_attempts'
            and has_function_privilege('service_role', p.oid, 'execute')
            and not has_function_privilege('authenticated', p.oid, 'execute')
            and not has_function_privilege('anon', p.oid, 'execute')) as m47_locked_down`);
    expect([Number(r.m47_function), Number(r.m47_locked_down)]).toEqual([1, 1]);
  });
});

describe("attempts nobody finished", () => {
  it("marks started and sent attempts expired after 3 days, and leaves newer ones", async () => {
    const oldCreated = await attempt({ status: "created", ageDays: 4 });
    const oldRedirected = await attempt({ status: "redirected", ageDays: 5 });
    const freshCreated = await attempt({ status: "created", ageDays: 1 });
    const freshRedirected = await attempt({ status: "redirected", ageDays: 2 });
    expect((await tidy()).expired).toBe(2);
    expect(await statusOf(oldCreated)).toBe("expired");
    expect(await statusOf(oldRedirected)).toBe("expired");
    expect(await statusOf(freshCreated)).toBe("created");
    expect(await statusOf(freshRedirected)).toBe("redirected");
  });

  it("never changes an attempt that holds or may hold money, however old", async () => {
    const ids: Record<string, string> = {};
    for (const s of ["paid", "review", "resolved", "refunded", "failed"]) ids[s] = await attempt({ status: s, ageDays: 10 });
    expect((await tidy()).expired).toBe(0);
    for (const [s, id] of Object.entries(ids)) expect(await statusOf(id), s).toBe(s);
  });

  it("still accepts a late payment message for an attempt it expired", async () => {
    const fee = await newFee(otherStudent, 150000);
    const id = await attempt({ who: otherStudent, fee, amount: 150000, status: "redirected", ageDays: 6 });
    expect((await tidy()).expired).toBe(1);
    expect(await statusOf(id)).toBe("expired");
    const r = (await svc(`select apply_gateway_event($1,'sandbox','evt_late_1','paid',$2,150000,'SBX-LATE-1',null,null) r`, [academy, id]))[0].r;
    expect(r.outcome).toBe("paid");
    expect(await statusOf(id)).toBe("paid");
    expect((await row(`select status, amount_paisa from fee_payments where fee_id=$1`, [fee]))).toMatchObject({ status: "approved", amount_paisa: 150000 });
  });

  it("is a no-op the second time", async () => {
    expect(await tidy()).toEqual({ expired: 0, attempts_removed: 0, messages_removed: 0 });
  });
});

describe("old failed and expired attempts", () => {
  it("deletes failed and expired attempts after 90 days and keeps younger ones", async () => {
    const oldFailed = await attempt({ status: "failed", ageDays: 100 });
    const oldExpired = await attempt({ status: "expired", ageDays: 95 });
    const youngFailed = await attempt({ status: "failed", ageDays: 60 });
    const youngExpired = await attempt({ status: "expired", ageDays: 89 });
    expect((await tidy()).attempts_removed).toBe(2);
    expect(await statusOf(oldFailed)).toBeUndefined();
    expect(await statusOf(oldExpired)).toBeUndefined();
    expect(await statusOf(youngFailed)).toBe("failed");
    expect(await statusOf(youngExpired)).toBe("expired");
  });

  it("keeps the money record: paid, review, resolved and refunded attempts are never deleted", async () => {
    const ids: Record<string, string> = {};
    for (const s of ["paid", "review", "resolved", "refunded"]) ids[s] = await attempt({ status: s, ageDays: 400 });
    expect((await tidy()).attempts_removed).toBe(0);
    for (const [s, id] of Object.entries(ids)) expect(await statusOf(id), s).toBe(s);
  });

  it("keeps an attempt that is linked to a payment even if it looks abandoned", async () => {
    const fee = await newFee(student, 100000);
    const id = await attempt({ fee, status: "expired", ageDays: 200 });
    const pay = await row(
      `insert into fee_payments (academy_id,fee_id,student_id,amount_paisa,method,reference,paid_on,status,source,receipt_no,decided_at)
       values ($1,$2,$3,100000,'other','HK-LINK-1',$4,'approved','gateway',public.allocate_receipt($1),now()) returning id`,
      [academy, fee, student, today],
    );
    await su(`update payment_intents set payment_id=$2 where id=$1`, [id, pay.id]);
    expect((await tidy()).attempts_removed).toBe(0);
    expect(await statusOf(id)).toBe("expired");
  });
});

describe("old gateway messages", () => {
  it("deletes messages after 180 days and keeps newer ones", async () => {
    const old = await message({ ageDays: 200 });
    const young = await message({ ageDays: 179 });
    const fresh = await message({ ageDays: 0 });
    expect((await tidy()).messages_removed).toBe(1);
    expect(await messageExists(old)).toBe(false);
    expect(await messageExists(young)).toBe(true);
    expect(await messageExists(fresh)).toBe(true);
  });

  it("keeps an old message while its attempt still waits for staff review", async () => {
    const waiting = await attempt({ status: "review", ageDays: 300 });
    const done = await attempt({ status: "paid", ageDays: 300 });
    const keep = await message({ intent: waiting, ageDays: 250 });
    const drop = await message({ intent: done, ageDays: 250 });
    expect((await tidy()).messages_removed).toBe(1);
    expect(await messageExists(keep)).toBe(true);
    expect(await messageExists(drop)).toBe(false);
  });

  it("survives deleting the attempt a message points at", async () => {
    const id = await attempt({ status: "failed", ageDays: 120 });
    const m = await message({ intent: id, ageDays: 10 });
    expect((await tidy()).attempts_removed).toBe(1);
    expect(await messageExists(m)).toBe(true);
    expect((await row(`select intent_id from payment_events where id=$1`, [m])).intent_id).toBeNull();
  });
});
