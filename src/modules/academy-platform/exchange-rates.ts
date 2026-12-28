import { CURRENCY_CODES } from "./currency";

// Live exchange rates, US dollar to every currency the academy can bill in. The feed is free and needs no key: a daily file of
// currency rates published on a public CDN, with a second copy on another host in case the first is down. Nothing about the academy
// or its students is sent to it: it is a plain GET of a public file.

export const RATE_FEEDS = [
  "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json",
  "https://latest.currency-api.pages.dev/v1/currencies/usd.json",
];

/** A stored live rate older than this is fetched again the next time the academy charges. */
export const RATE_MAX_AGE_HOURS = 24;

export type FetchLike = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

/** Reads the feed's JSON ({"date": "...", "usd": {"gbp": 0.79, ...}}) into {GBP: 0.79, ...}, keeping only supported currencies
 *  with a finite positive number. Anything else in the file is ignored. Returns null if the shape is not the one expected. */
export function parseRates(body: unknown): Record<string, number> | null {
  if (!body || typeof body !== "object") return null;
  const usd = (body as { usd?: unknown }).usd;
  if (!usd || typeof usd !== "object") return null;
  const out: Record<string, number> = {};
  for (const code of CURRENCY_CODES) {
    if (code === "USD") continue;
    const v = (usd as Record<string, unknown>)[code.toLowerCase()];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0.001 && v <= 100000) out[code] = v;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** Fetches today's rates, trying each feed in turn with an 8 second limit. Null if none answered with usable rates. */
export async function fetchUsdRates(fetchImpl: FetchLike = fetch as unknown as FetchLike, feeds: string[] = RATE_FEEDS): Promise<Record<string, number> | null> {
  for (const url of feeds) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    try {
      const res = await fetchImpl(url, { signal: ctl.signal, headers: { accept: "application/json" } });
      if (!res.ok) continue;
      const rates = parseRates(await res.json());
      if (rates) return rates;
    } catch {
      // timed out, offline or not JSON: try the next copy
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

export type StoredRate = { currency: string; per_usd: number; source: "live" | "manual"; updated_at: string };

/** Which of the needed currencies still need a fresh rate: none saved yet, or a live rate older than the limit. A rate the academy
 *  typed by hand is never replaced by a fetched one. USD never needs one. */
export function ratesToRefresh(needed: string[], stored: StoredRate[], now: number = Date.now()): string[] {
  const byCode = new Map(stored.map((r) => [r.currency, r]));
  const out = new Set<string>();
  for (const code of needed) {
    if (code === "USD") continue;
    const have = byCode.get(code);
    if (!have) out.add(code);
    else if (have.source === "live" && now - new Date(have.updated_at).getTime() > RATE_MAX_AGE_HOURS * 3_600_000) out.add(code);
  }
  return [...out].sort();
}
