import { z } from "zod";

// Online payment of student fees (migration 46). This file holds what does not touch the network or the database, so it can be tested alone:
// the list of gateways, the shape of the message a gateway sends us, and how that message is signed and checked.
//
// The platform never holds student money. Each academy has its own merchant account with a gateway, the gateway tells us when a payment
// went through, and the database turns that message into an approved payment with a receipt (apply_gateway_event). Card details never reach us.
//
// Only the "sandbox" gateway is built. It is a practice gateway that moves no money, so an academy can try the whole flow. A real gateway
// (JazzCash, Easypaisa, PayFast, a card processor) needs the academy's merchant account and that gateway's own documentation: it would add
// one entry here, one adapter that starts the checkout and one that reads the gateway's message, and nothing else changes.

export const GATEWAY_IDS = ["sandbox"] as const;
export type GatewayId = (typeof GATEWAY_IDS)[number];
export type GatewayMode = "test" | "live";
export const isGatewayId = (v: unknown): v is GatewayId => typeof v === "string" && (GATEWAY_IDS as readonly string[]).includes(v);

export const GATEWAY_LABEL: Record<GatewayId, string> = { sandbox: "Practice gateway (sandbox)" };

/** What a gateway can tell us about a payment. */
export const EVENT_TYPES = ["paid", "failed", "refunded"] as const;
export type GatewayEventType = (typeof EVENT_TYPES)[number];

export type GatewayEvent = {
  /** The gateway's own id for this message. The same id twice is applied once. */
  id: string;
  type: GatewayEventType;
  /** Our payment attempt (payment_intents.id), which we gave the gateway when the student was sent to pay. */
  intent: string;
  amountPaisa: number | null;
  reference: string | null;
  method: string | null;
  reason: string | null;
};

export class GatewayError extends Error {
  constructor(message: string, readonly status: number = 400) { super(message); }
}

/**
 * The practice gateway moves no money, so it must never be reachable on a live site by accident. It is on while developing, and on a
 * deployed site only when PAYMENTS_SANDBOX=1 is set, for example on a demo academy.
 */
export function sandboxAllowed(env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV !== "production" || env.PAYMENTS_SANDBOX === "1";
}

/** A gateway that can be used here and now. */
export const gatewayUsable = (provider: string, env?: Record<string, string | undefined>): provider is GatewayId =>
  isGatewayId(provider) && (provider !== "sandbox" || sandboxAllowed(env));

// ------------------------------------------------------------------ signing

/** The header the practice gateway sends: `t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>" with the academy's webhook secret>`. */
export const SIGNATURE_HEADER = "x-ilm-signature";
/** A message older (or newer) than this is refused, so a captured one cannot be replayed later. */
export const TOLERANCE_SECONDS = 300;
export const MAX_BODY_BYTES = 16_384;

const enc = new TextEncoder();

export async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
  return Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Compares two strings without leaking, through timing, how much of the guess was right. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function signBody(secret: string, body: string, nowSeconds: number): Promise<string> {
  return `t=${nowSeconds},v1=${await hmacHex(secret, `${nowSeconds}.${body}`)}`;
}

/** True only when the header was made from exactly this body and secret, recently. Any malformed header is simply false. */
export async function verifySignature(secret: string, body: string, header: string | null | undefined, nowSeconds: number, tolerance = TOLERANCE_SECONDS): Promise<boolean> {
  if (!secret || !header) return false;
  const m = /^t=(\d{9,12}),v1=([0-9a-f]{64})$/.exec(header.trim());
  if (!m) return false;
  const t = Number(m[1]);
  if (!Number.isSafeInteger(t) || Math.abs(nowSeconds - t) > tolerance) return false;
  return safeEqual(await hmacHex(secret, `${t}.${body}`), m[2]);
}

// ------------------------------------------------------------------ the message

const text = (max: number) => z.string().trim().max(max).nullish().transform((v) => v || null);
const eventSchema = z.object({
  id: z.string().trim().min(3).max(120),
  type: z.enum(EVENT_TYPES),
  intent: z.uuid(),
  amount_paisa: z.number().int().min(0).max(500_000_000).nullish().transform((v) => v ?? null),
  reference: text(120),
  method: text(40),
  reason: text(300),
});

/** Reads the practice gateway's message. Anything that does not fit is refused with a 400. */
export function parseSandboxEvent(body: string): GatewayEvent {
  let json: unknown;
  try { json = JSON.parse(body); } catch { throw new GatewayError("The message is not valid JSON.", 400); }
  const r = eventSchema.safeParse(json);
  if (!r.success) throw new GatewayError("The message is missing something or has a wrong value.", 400);
  const d = r.data;
  return { id: d.id, type: d.type, intent: d.intent, amountPaisa: d.amount_paisa, reference: d.reference, method: d.method, reason: d.reason };
}

/** The practice gateway's message, as it is sent (and signed). */
export function sandboxBody(e: GatewayEvent): string {
  return JSON.stringify({ id: e.id, type: e.type, intent: e.intent, amount_paisa: e.amountPaisa, reference: e.reference, method: e.method, reason: e.reason });
}

/** Where a student pays. The practice gateway has a page of its own; a real one would return the gateway's hosted checkout. */
export function checkoutPath(provider: GatewayId, intentId: string): string {
  switch (provider) {
    case "sandbox": return `/pay/sandbox/${intentId}`;
  }
}

/** Our reference for the attempt, shown on the gateway's page and kept on the attempt. */
export const providerRef = (provider: GatewayId, intentId: string): string => `${provider === "sandbox" ? "sbx" : provider}_${intentId.replaceAll("-", "").slice(0, 16)}`;
