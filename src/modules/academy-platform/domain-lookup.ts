import { isPlatformHost, normalizeHostname } from "./domains";

// Which academy owns the address a request arrived on? Runs in the middleware on every request to a non-platform host, so it is
// small, has no server-only imports, and answers from a short-lived memory cache. It never throws: when the lookup cannot be
// answered the request is served as the platform's own site, so a database hiccup never turns into an error page for everyone.

export type ResolverOptions = {
  /** Base URL of the Supabase project (https://xxxx.supabase.co) and its publishable key. Without both, nothing is looked up. */
  supabaseUrl: string | undefined;
  publishableKey: string | undefined;
  /** The platform's own host (from the site URL), so requests there never cost a lookup. */
  platformHost: string | null;
  fetchImpl?: typeof fetch;
  now?: () => number;
  /** How long a found academy / a "no academy here" answer is remembered. */
  foundTtlMs?: number;
  missTtlMs?: number;
  /** How long a failed lookup is remembered, so a struggling database is not asked on every request. */
  errorTtlMs?: number;
  timeoutMs?: number;
  maxEntries?: number;
};

type Entry = { slug: string | null; expires: number };

const SLUG = /^[a-z0-9][a-z0-9-]{1,79}$/;

export function createHostResolver(opts: ResolverOptions) {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const now = opts.now ?? Date.now;
  const foundTtl = opts.foundTtlMs ?? 60_000;
  const missTtl = opts.missTtlMs ?? 30_000;
  const errorTtl = opts.errorTtlMs ?? 5_000;
  const timeout = opts.timeoutMs ?? 2_500;
  const max = opts.maxEntries ?? 500;
  const cache = new Map<string, Entry>();
  const inFlight = new Map<string, Promise<string | null>>();

  function remember(host: string, slug: string | null, ttl: number) {
    if (cache.size >= max && !cache.has(host)) {
      // Drop expired entries first; if the cache is still full, drop the oldest one.
      for (const [k, v] of cache) if (v.expires <= now()) cache.delete(k);
      if (cache.size >= max) cache.delete(cache.keys().next().value as string);
    }
    cache.set(host, { slug, expires: now() + ttl });
  }

  async function ask(host: string): Promise<string | null> {
    const stale = cache.get(host);
    try {
      const res = await fetchImpl(`${opts.supabaseUrl}/rest/v1/rpc/resolve_domain`, {
        method: "POST",
        headers: { apikey: opts.publishableKey as string, "content-type": "application/json" },
        body: JSON.stringify({ p_hostname: host }),
        signal: AbortSignal.timeout(timeout),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`resolve_domain ${res.status}`);
      const body: unknown = await res.json();
      const slug = typeof body === "string" && SLUG.test(body) ? body : null;
      remember(host, slug, slug ? foundTtl : missTtl);
      return slug;
    } catch {
      // An address that was working a moment ago keeps working through a short outage; anything else is served as the platform.
      const slug = stale?.slug ?? null;
      remember(host, slug, errorTtl);
      return slug;
    }
  }

  /** The academy slug for a Host header value, or null when the host is the platform (or unknown, or the lookup failed). */
  return async function resolveHost(hostHeader: string | null | undefined): Promise<string | null> {
    if (!opts.supabaseUrl || !opts.publishableKey || !hostHeader) return null;
    const host = normalizeHostname(hostHeader);
    if (isPlatformHost(host, opts.platformHost)) return null;
    const hit = cache.get(host);
    if (hit && hit.expires > now()) return hit.slug;
    const pending = inFlight.get(host);
    if (pending) return pending;
    const job = ask(host).finally(() => inFlight.delete(host));
    inFlight.set(host, job);
    return job;
  };
}
