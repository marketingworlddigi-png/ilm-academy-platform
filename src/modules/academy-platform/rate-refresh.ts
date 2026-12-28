import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { CURRENCY_CODES } from "./currency";
import { fetchUsdRates, ratesToRefresh, type FetchLike, type StoredRate } from "./exchange-rates";

type Db = Awaited<ReturnType<typeof createClient>>;

// Keeps an academy's exchange-rate table current. Called when fees are charged (for the currencies that charge needs) and from the
// "Get today's rates" button on the fee settings page. A rate the academy typed by hand is never replaced unless it asks for every rate.

export type RefreshResult = { ok: boolean; updated: number; message: string | null };

export async function storedRates(supabase: Db, academyId: string): Promise<StoredRate[] | null> {
  const { data, error } = await supabase.rpc("fee_rates", { p_academy: academyId });
  if (error || !Array.isArray(data)) return null;
  return (data as { currency: string; per_usd: number | string; source: string; updated_at: string }[]).map((r) => ({
    currency: r.currency, per_usd: Number(r.per_usd), source: r.source === "manual" ? "manual" : "live", updated_at: r.updated_at,
  }));
}

/** Fetch today's rates and save the ones in `wanted` (default: every supported currency). `replaceManual` also overwrites typed rates. */
export async function refreshRates(
  supabase: Db, academyId: string, opts: { wanted?: string[]; replaceManual?: boolean; fetchImpl?: FetchLike } = {},
): Promise<RefreshResult> {
  const stored = await storedRates(supabase, academyId);
  if (stored === null) return { ok: false, updated: 0, message: "Exchange rates are not set up yet. Run the latest database update first." };
  const wanted = (opts.wanted ?? CURRENCY_CODES).filter((c) => c !== "USD");
  const typed = new Set(stored.filter((r) => r.source === "manual").map((r) => r.currency));
  const todo = opts.replaceManual ? wanted : ratesToRefresh(wanted, stored).filter((c) => !typed.has(c));
  if (todo.length === 0) return { ok: true, updated: 0, message: null };
  const live = await fetchUsdRates(opts.fetchImpl);
  if (!live) return { ok: false, updated: 0, message: "Could not reach the live exchange-rate feed. Try again in a minute, or type the rates yourself." };
  const send: Record<string, number> = {};
  for (const c of todo) if (live[c]) send[c] = live[c];
  if (Object.keys(send).length === 0) return { ok: false, updated: 0, message: "The live feed did not include the currencies needed. Type those rates yourself." };
  const { data, error } = await supabase.rpc("save_fee_rates", { p_academy: academyId, p_rates: send, p_source: "live" });
  if (error) return { ok: false, updated: 0, message: error.message };
  return { ok: true, updated: Number(data ?? 0), message: null };
}
