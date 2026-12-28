import { describe, expect, it } from "vitest";
import { CURRENCY_CODES } from "@/modules/academy-platform/currency";
import { RATE_FEEDS, RATE_MAX_AGE_HOURS, fetchUsdRates, parseRates, ratesToRefresh, type FetchLike, type StoredRate } from "@/modules/academy-platform/exchange-rates";

const feedBody = { date: "2026-12-21", usd: { gbp: 0.79, cad: 1.36, pkr: 280.5, eur: 0.92, jpy: 150, usd: 1, aed: 3.67 } };

describe("parseRates", () => {
  it("keeps only the currencies an academy can bill in", () => {
    const r = parseRates(feedBody)!;
    expect(r).toEqual({ GBP: 0.79, CAD: 1.36, PKR: 280.5, EUR: 0.92, AED: 3.67 });
    expect(r).not.toHaveProperty("JPY");
    expect(r).not.toHaveProperty("USD");
  });

  it("only ever returns supported codes", () => {
    for (const code of Object.keys(parseRates(feedBody)!)) expect(CURRENCY_CODES).toContain(code);
  });

  it("rejects numbers the database would refuse", () => {
    expect(parseRates({ usd: { gbp: 0, cad: -1, eur: Number.NaN, aed: 200000, pkr: "280", sar: 3.75 } })).toEqual({ SAR: 3.75 });
  });

  it("gives null for anything that is not the expected shape", () => {
    for (const bad of [null, undefined, 5, "x", [], {}, { usd: null }, { usd: "x" }, { usd: {} }, { usd: { jpy: 150 } }]) {
      expect(parseRates(bad), JSON.stringify(bad)).toBeNull();
    }
  });
});

const respond = (ok: boolean, body: unknown): Awaited<ReturnType<FetchLike>> => ({ ok, json: async () => body });

describe("fetchUsdRates", () => {
  it("reads the first feed when it answers", async () => {
    const seen: string[] = [];
    const f: FetchLike = async (url) => { seen.push(url); return respond(true, feedBody); };
    const r = await fetchUsdRates(f);
    expect(r?.GBP).toBe(0.79);
    expect(seen).toEqual([RATE_FEEDS[0]]);
  });

  it("falls back to the second feed when the first is down, errors or sends junk", async () => {
    for (const first of [
      async () => { throw new Error("offline"); },
      async () => respond(false, null),
      async () => respond(true, { nonsense: true }),
      async () => ({ ok: true, json: async () => { throw new Error("not json"); } }),
    ]) {
      const seen: string[] = [];
      const f: FetchLike = async (url) => { seen.push(url); return url === RATE_FEEDS[0] ? first() : respond(true, feedBody); };
      expect((await fetchUsdRates(f))?.CAD, String(first)).toBe(1.36);
      expect(seen).toEqual([RATE_FEEDS[0], RATE_FEEDS[1]]);
    }
  });

  it("gives null when every feed fails, without throwing", async () => {
    const f: FetchLike = async () => { throw new Error("offline"); };
    expect(await fetchUsdRates(f)).toBeNull();
    expect(await fetchUsdRates(async () => respond(false, null))).toBeNull();
  });

  it("only sends a plain GET of the public file (no academy or student details)", async () => {
    const calls: { url: string; headers?: Record<string, string> }[] = [];
    const f: FetchLike = async (url, init) => { calls.push({ url, headers: init?.headers }); return respond(true, feedBody); };
    await fetchUsdRates(f);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(RATE_FEEDS[0]);
    expect(Object.keys(calls[0].headers ?? {})).toEqual(["accept"]);
  });

  it("stops waiting for a feed that never answers and moves on", async () => {
    const f: FetchLike = (url, init) =>
      url === RATE_FEEDS[0]
        ? new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))))
        : Promise.resolve(respond(true, feedBody));
    const real = globalThis.setTimeout;
    // Make the 8 second limit fire straight away so the test does not wait for it.
    globalThis.setTimeout = ((fn: () => void) => real(fn, 0)) as unknown as typeof setTimeout;
    try {
      expect((await fetchUsdRates(f))?.GBP).toBe(0.79);
    } finally {
      globalThis.setTimeout = real;
    }
  });
});

describe("ratesToRefresh", () => {
  const NOW = Date.parse("2026-12-21T12:00:00Z");
  const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
  const rate = (currency: string, source: "live" | "manual", h: number): StoredRate => ({ currency, per_usd: 1.5, source, updated_at: hoursAgo(h) });

  it("never needs a rate for US dollars", () => {
    expect(ratesToRefresh(["USD"], [], NOW)).toEqual([]);
  });

  it("asks for every needed currency that has no rate yet, sorted and without repeats", () => {
    expect(ratesToRefresh(["PKR", "GBP", "USD", "GBP", "CAD"], [], NOW)).toEqual(["CAD", "GBP", "PKR"]);
  });

  it("keeps a fresh live rate and refreshes a stale one", () => {
    const stored = [rate("GBP", "live", 1), rate("CAD", "live", RATE_MAX_AGE_HOURS + 1)];
    expect(ratesToRefresh(["GBP", "CAD"], stored, NOW)).toEqual(["CAD"]);
  });

  it("never replaces a rate someone typed by hand, however old", () => {
    expect(ratesToRefresh(["PKR"], [rate("PKR", "manual", 24 * 90)], NOW)).toEqual([]);
  });

  it("ignores rates for currencies that are not needed", () => {
    expect(ratesToRefresh(["GBP"], [rate("CAD", "live", 500)], NOW)).toEqual(["GBP"]);
  });
});
