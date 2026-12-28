import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  GatewayError, MAX_BODY_BYTES, TOLERANCE_SECONDS, checkoutPath, gatewayUsable, hmacHex, isGatewayId, parseSandboxEvent, providerRef, safeEqual,
  sandboxAllowed, sandboxBody, signBody, verifySignature, type GatewayEvent,
} from "@/modules/payments/gateway";
import { processGatewayWebhook, type GatewayStore } from "@/modules/payments/webhook";

const SECRET = "a".repeat(64);
const ACADEMY = "11111111-1111-4111-8111-111111111111";
const INTENT = "22222222-2222-4222-8222-222222222222";
const NOW = 1_800_000_000;
const DEV = { NODE_ENV: "development" };
const PROD = { NODE_ENV: "production" };

const event = (over: Partial<GatewayEvent> = {}): GatewayEvent => ({
  id: "evt_12345", type: "paid", intent: INTENT, amountPaisa: 250000, reference: "SBX-ABC123", method: "card", reason: null, ...over,
});

describe("signing", () => {
  it("matches an independent HMAC-SHA256", async () => {
    expect(await hmacHex(SECRET, "hello")).toBe(createHmac("sha256", SECRET).update("hello").digest("hex"));
  });

  it("signs the timestamp and the body together", async () => {
    const header = await signBody(SECRET, '{"a":1}', NOW);
    expect(header).toBe(`t=${NOW},v1=${createHmac("sha256", SECRET).update(`${NOW}.{"a":1}`).digest("hex")}`);
    expect(await verifySignature(SECRET, '{"a":1}', header, NOW)).toBe(true);
  });

  it("accepts a message within the time window and refuses one outside it", async () => {
    const header = await signBody(SECRET, "{}", NOW);
    expect(await verifySignature(SECRET, "{}", header, NOW + TOLERANCE_SECONDS)).toBe(true);
    expect(await verifySignature(SECRET, "{}", header, NOW - TOLERANCE_SECONDS)).toBe(true);
    expect(await verifySignature(SECRET, "{}", header, NOW + TOLERANCE_SECONDS + 1)).toBe(false);
    expect(await verifySignature(SECRET, "{}", header, NOW - TOLERANCE_SECONDS - 1)).toBe(false);
  });

  it("refuses a changed body, a wrong secret and a changed timestamp", async () => {
    const header = await signBody(SECRET, '{"amount":100}', NOW);
    expect(await verifySignature(SECRET, '{"amount":999}', header, NOW)).toBe(false);
    expect(await verifySignature("b".repeat(64), '{"amount":100}', header, NOW)).toBe(false);
    expect(await verifySignature(SECRET, '{"amount":100}', header.replace(`t=${NOW}`, `t=${NOW + 1}`), NOW)).toBe(false);
  });

  it("refuses anything that is not exactly the format", async () => {
    const good = await signBody(SECRET, "{}", NOW);
    const sig = good.split("v1=")[1];
    for (const bad of [
      null, undefined, "", "garbage", `t=${NOW}`, `v1=${sig}`, `t=${NOW},v1=${sig.toUpperCase()}`, `t=${NOW},v1=${sig.slice(1)}`, `t=${NOW},v1=${sig}00`,
      `t=abc,v1=${sig}`, `t=-${NOW},v1=${sig}`, `t=${NOW}, v1=${sig}`, `t=${NOW},v1=${sig},v1=${sig}`, `t=${NOW};v1=${sig}`,
    ]) expect(await verifySignature(SECRET, "{}", bad as string | null | undefined, NOW), String(bad)).toBe(false);
    // Whitespace around the whole header is harmless.
    expect(await verifySignature(SECRET, "{}", `  ${good}  `, NOW)).toBe(true);
  });

  it("never accepts an empty secret", async () => {
    const header = await signBody(SECRET, "{}", NOW);
    expect(await verifySignature("", "{}", header, NOW)).toBe(false);
    await expect(signBody("", "{}", NOW)).rejects.toThrow();
  });

  it("compares in a way that checks every character", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual("", "")).toBe(true);
  });
});

describe("the practice gateway's message", () => {
  it("is read back exactly as it was written", () => {
    const e = event();
    expect(parseSandboxEvent(sandboxBody(e))).toEqual(e);
  });

  it("treats missing optional parts as nothing", () => {
    const e = parseSandboxEvent(JSON.stringify({ id: "evt_1x", type: "failed", intent: INTENT }));
    expect(e).toEqual({ id: "evt_1x", type: "failed", intent: INTENT, amountPaisa: null, reference: null, method: null, reason: null });
    expect(parseSandboxEvent(JSON.stringify({ id: "evt_1x", type: "paid", intent: INTENT, reference: "   ", reason: "" })).reference).toBeNull();
  });

  it("refuses what it cannot trust", () => {
    const base = { id: "evt_12345", type: "paid", intent: INTENT, amount_paisa: 100 };
    for (const bad of [
      "not json", "null", "[]", "{}", JSON.stringify({ ...base, type: "chargeback" }), JSON.stringify({ ...base, intent: "nope" }), JSON.stringify({ ...base, id: "ab" }),
      JSON.stringify({ ...base, id: "x".repeat(121) }), JSON.stringify({ ...base, amount_paisa: -1 }), JSON.stringify({ ...base, amount_paisa: 10.5 }),
      JSON.stringify({ ...base, amount_paisa: "100" }), JSON.stringify({ ...base, amount_paisa: 500_000_001 }), JSON.stringify({ ...base, reason: "x".repeat(301) }),
    ]) {
      expect(() => parseSandboxEvent(bad), bad).toThrow(GatewayError);
    }
    try { parseSandboxEvent("{"); } catch (e) { expect((e as GatewayError).status).toBe(400); }
  });

  it("ignores extra fields", () => {
    expect(parseSandboxEvent(JSON.stringify({ id: "evt_1x", type: "paid", intent: INTENT, amount_paisa: 5, isAdmin: true }))).not.toHaveProperty("isAdmin");
  });
});

describe("which gateways can be used", () => {
  it("knows the gateways it has", () => {
    expect(isGatewayId("sandbox")).toBe(true);
    for (const v of ["payfast", "", null, undefined, 3, "SANDBOX"]) expect(isGatewayId(v)).toBe(false);
  });

  it("keeps the practice gateway off a live site unless it is asked for", () => {
    expect(sandboxAllowed(DEV)).toBe(true);
    expect(sandboxAllowed({ NODE_ENV: "test" })).toBe(true);
    expect(sandboxAllowed(PROD)).toBe(false);
    expect(sandboxAllowed({ ...PROD, PAYMENTS_SANDBOX: "0" })).toBe(false);
    expect(sandboxAllowed({ ...PROD, PAYMENTS_SANDBOX: "true" })).toBe(false);
    expect(sandboxAllowed({ ...PROD, PAYMENTS_SANDBOX: "1" })).toBe(true);
    expect(gatewayUsable("sandbox", PROD)).toBe(false);
    expect(gatewayUsable("sandbox", DEV)).toBe(true);
    expect(gatewayUsable("payfast", DEV)).toBe(false);
  });

  it("builds the checkout address and our reference for an attempt", () => {
    expect(checkoutPath("sandbox", INTENT)).toBe(`/pay/sandbox/${INTENT}`);
    expect(providerRef("sandbox", INTENT)).toBe("sbx_2222222222224222");
    expect(providerRef("sandbox", INTENT)).toMatch(/^[a-z0-9_]{3,120}$/);
  });
});

function fakeStore(over: Partial<GatewayStore> = {}) {
  const secretFor = vi.fn<GatewayStore["secretFor"]>(async () => SECRET);
  const apply = vi.fn<GatewayStore["apply"]>(async () => ({ outcome: "paid" }));
  return { store: { secretFor, apply, ...over } as GatewayStore, secretFor, apply };
}
const send = async (store: GatewayStore, over: { provider?: string; academy?: string; raw?: string; signature?: string | null; env?: Record<string, string | undefined>; now?: number; secret?: string } = {}) => {
  const raw = over.raw ?? sandboxBody(event());
  const signature = over.signature === undefined ? await signBody(over.secret ?? SECRET, raw, NOW) : over.signature;
  return processGatewayWebhook(store, { provider: over.provider ?? "sandbox", academy: over.academy ?? ACADEMY, raw, signature, nowSeconds: over.now ?? NOW, env: over.env ?? DEV });
};

describe("receiving a message from a gateway", () => {
  it("applies a correctly signed message and reports what the database decided", async () => {
    const { store, apply } = fakeStore();
    const r = await send(store);
    expect(r).toEqual({ status: 200, body: { ok: true, outcome: "paid" } });
    expect(apply).toHaveBeenCalledWith(ACADEMY, "sandbox", event());
  });

  it("passes on whatever the database says, including a refusal to apply", async () => {
    const { store } = fakeStore({ apply: async () => ({ outcome: "amount_mismatch" }) });
    expect(await send(store)).toEqual({ status: 200, body: { ok: true, outcome: "amount_mismatch" } });
  });

  it("answers the same way for an unknown gateway, a bad academy and an academy with no setup", async () => {
    const none = fakeStore({ secretFor: async () => null });
    const a = await send(none.store, { provider: "payfast" });
    const b = await send(fakeStore().store, { academy: "not-a-uuid" });
    const c = await send(none.store);
    for (const r of [a, b, c]) expect(r).toEqual({ status: 404, body: { ok: false, error: "Not found" } });
    expect(none.apply).not.toHaveBeenCalled();
  });

  it("does not exist on a live site while the practice gateway is off", async () => {
    const { store, secretFor, apply } = fakeStore();
    expect((await send(store, { env: PROD })).status).toBe(404);
    expect(secretFor).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
    expect((await send(store, { env: { ...PROD, PAYMENTS_SANDBOX: "1" } })).status).toBe(200);
  });

  it("refuses a message with no signature, a wrong one, one from another academy's secret, or an old one", async () => {
    const { store, apply } = fakeStore();
    expect((await send(store, { signature: null })).status).toBe(401);
    expect((await send(store, { signature: "t=1,v1=zz" })).status).toBe(401);
    expect((await send(store, { secret: "c".repeat(64) })).status).toBe(401);
    expect((await send(store, { now: NOW + TOLERANCE_SECONDS + 5 })).status).toBe(401);
    expect(apply).not.toHaveBeenCalled();
  });

  it("refuses a message whose body was changed after signing", async () => {
    const { store, apply } = fakeStore();
    const signature = await signBody(SECRET, sandboxBody(event({ amountPaisa: 100 })), NOW);
    const r = await send(store, { raw: sandboxBody(event({ amountPaisa: 250000 })), signature });
    expect(r.status).toBe(401);
    expect(apply).not.toHaveBeenCalled();
  });

  it("checks the signature before it reads the message", async () => {
    const { store, apply } = fakeStore();
    // Unsigned garbage is a 401, never a 400: an outsider learns nothing about what a valid message looks like.
    expect((await send(store, { raw: "not json", signature: null })).status).toBe(401);
    // Signed garbage is a 400.
    expect((await send(store, { raw: "not json" })).status).toBe(400);
    expect((await send(store, { raw: JSON.stringify({ id: "evt_1x", type: "refund?", intent: INTENT }) })).status).toBe(400);
    expect(apply).not.toHaveBeenCalled();
  });

  it("refuses a message that is too large before doing any work", async () => {
    const { store, secretFor } = fakeStore();
    const r = await send(store, { raw: "x".repeat(MAX_BODY_BYTES + 1) });
    expect(r.status).toBe(413);
    expect(secretFor).not.toHaveBeenCalled();
  });

  it("still applies a confirmation after the academy switched the gateway off", async () => {
    // The store hands back the secret whether or not the gateway is enabled: money may already have moved.
    const { store, apply } = fakeStore();
    expect((await send(store)).status).toBe(200);
    expect(apply).toHaveBeenCalledOnce();
  });

  it("asks the gateway to try again when the database could not take the message, and never shows the reason", async () => {
    const { store } = fakeStore({ apply: async () => ({ error: `connection to ${SECRET} refused` }) });
    const r = await send(store);
    expect(r.status).toBe(500);
    expect(JSON.stringify(r.body)).not.toContain(SECRET);
    expect(JSON.stringify(r.body)).not.toContain("connection");
  });

  it("looks the secret up by academy and gateway, with the academy id in lower case", async () => {
    const { store, secretFor } = fakeStore();
    await send(store, { academy: ACADEMY.toUpperCase() });
    expect(secretFor).toHaveBeenCalledWith(ACADEMY, "sandbox");
  });

  it("never puts the secret in any answer", async () => {
    const { store } = fakeStore();
    for (const over of [{}, { signature: null }, { raw: "{" }, { provider: "x" }, { now: NOW + 9999 }]) {
      const r = await send(store, over);
      expect(JSON.stringify(r)).not.toContain(SECRET);
    }
  });
});
