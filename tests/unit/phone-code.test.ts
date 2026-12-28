import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkPhoneCode, needsPhoneCode, startPhoneCode } from "@/modules/admission/phone-code";
import { codeHash } from "@/lib/whatsapp";

const KEYS = ["WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ACCESS_TOKEN", "WHATSAPP_OTP_TEMPLATE", "PHONE_VERIFY_SECRET"] as const;
const USER = "11111111-1111-4111-8111-111111111111";
const PHONE = "+923001234567";

type Reply = { data?: unknown; error?: { code?: string; message?: string } | null };
function fakeDb(opts: { verified?: boolean; rpc?: (name: string, args: Record<string, unknown>) => Reply } = {}) {
  const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
  const client = {
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: opts.verified ? { phone: PHONE } : null }) }) }) }),
    rpc: async (name: string, args: Record<string, unknown>) => { calls.push({ name, args }); return { data: null, error: null, ...(opts.rpc?.(name, args) ?? {}) }; },
  };
  return { db: client as never, calls };
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  for (const k of KEYS) delete process.env[k];
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const switchOn = () => {
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123"; process.env.WHATSAPP_ACCESS_TOKEN = "token";
  process.env.WHATSAPP_OTP_TEMPLATE = "otp"; process.env.PHONE_VERIFY_SECRET = "a-long-random-test-secret";
};

describe("while WhatsApp codes are not switched on", () => {
  it("asks for no code, sends nothing and touches nothing", async () => {
    const { db, calls } = fakeDb();
    expect(await needsPhoneCode(db, PHONE)).toBe(false);
    expect(await startPhoneCode(db, USER, PHONE)).toEqual({ ok: true, skipped: true });
    expect(await checkPhoneCode(db, USER, PHONE, "123456")).toEqual({ ok: true, skipped: true });
    expect(calls).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("with WhatsApp codes switched on", () => {
  beforeEach(switchOn);

  it("needs a code for a number that has not passed one, and not for one that has", async () => {
    expect(await needsPhoneCode(fakeDb().db, PHONE)).toBe(true);
    expect(await needsPhoneCode(fakeDb({ verified: true }).db, PHONE)).toBe(false);
  });

  it("stores only a keyed hash of the code and sends the code itself to WhatsApp", async () => {
    const { db, calls } = fakeDb();
    const r = await startPhoneCode(db, USER, PHONE);
    expect(r.ok).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].name).toBe("start_phone_verification");
    expect(calls[0].args.p_phone).toBe(PHONE);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = (fetchMock.mock.calls[0] as unknown[])[1] as { body: string };
    const sent = JSON.parse(init.body);
    expect(sent.to).toBe("923001234567");
    const code = sent.template.components[0].parameters[0].text as string;
    expect(code).toMatch(/^[0-9]{6}$/);
    // The database is given the hash, never the code, and the hash is the one the check will recompute.
    expect(String(calls[0].args.p_code_hash)).not.toContain(code);
    expect(calls[0].args.p_code_hash).toBe(await codeHash(USER, PHONE, code));
  });

  it("does not text a number that is already verified", async () => {
    const { db, calls } = fakeDb({ verified: true });
    expect(await startPhoneCode(db, USER, PHONE)).toEqual({ ok: true, verified: true });
    expect(calls).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends nothing when the database refuses the request (too many codes)", async () => {
    const { db } = fakeDb({ rpc: () => ({ error: { code: "53400", message: "Wait a minute before asking for another code" } }) });
    const r = await startPhoneCode(db, USER, PHONE);
    expect(r.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says so when WhatsApp refuses to deliver", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 400 }));
    const r = await startPhoneCode(fakeDb().db, USER, PHONE);
    expect(r).toEqual({ ok: false, message: "We could not send the code to WhatsApp. Check the number and try again in a minute." });
  });

  it("checks a code against the hash of that person, that number and that code", async () => {
    const { db, calls } = fakeDb({ rpc: () => ({ data: true }) });
    const r = await checkPhoneCode(db, USER, PHONE, "123456");
    expect(r).toEqual({ ok: true, verified: true, message: "Your WhatsApp number is verified." });
    expect(calls[0].name).toBe("check_phone_verification");
    expect(calls[0].args).toEqual({ p_phone: PHONE, p_code_hash: await codeHash(USER, PHONE, "123456") });
    // The same code for another person or another number is a different hash.
    expect(await codeHash("22222222-2222-4222-8222-222222222222", PHONE, "123456")).not.toBe(calls[0].args.p_code_hash);
    expect(await codeHash(USER, "+923009999999", "123456")).not.toBe(calls[0].args.p_code_hash);
  });

  it("does not verify a wrong code, and points at the code field", async () => {
    const r = await checkPhoneCode(fakeDb({ rpc: () => ({ data: false }) }).db, USER, PHONE, "000000");
    expect(r).toEqual({ ok: false, message: "That code is not right. Check it and try again.", field: "code" });
  });
});
