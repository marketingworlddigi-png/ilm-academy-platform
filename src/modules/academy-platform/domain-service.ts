import "server-only";
import type { CloudflareHost } from "./domains";

// The two outside services an academy's own web address needs: a DNS lookup (is the verification record there, does the CNAME
// point to us) and Cloudflare for SaaS (the secure certificate and the routing for that address). Neither is called until the academy
// has proved it owns the domain, so nobody can register an address in the platform's Cloudflare zone by simply typing it in.

const DOH = ["https://cloudflare-dns.com/dns-query", "https://dns.google/resolve"] as const;
const CF = "https://api.cloudflare.com/client/v4";

async function getJson(url: string, init: RequestInit, ms = 6000): Promise<unknown> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(ms), cache: "no-store" });
  if (!res.ok && res.status !== 400 && res.status !== 404 && res.status !== 409) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Answers of one DNS type for a name, over DNS-over-HTTPS (Cloudflare first, then Google). An empty list means none were found. Throws if neither answers. */
export async function dnsLookup(name: string, type: "TXT" | "CNAME"): Promise<string[]> {
  let failure: unknown = null;
  for (const base of DOH) {
    try {
      const json = (await getJson(`${base}?name=${encodeURIComponent(name)}&type=${type}`, { headers: { accept: "application/dns-json" } })) as {
        Answer?: { type: number; data: string }[];
      };
      const wanted = type === "TXT" ? 16 : 5;
      return (json.Answer ?? []).filter((a) => a.type === wanted).map((a) => a.data);
    } catch (e) {
      failure = e;
    }
  }
  throw failure instanceof Error ? failure : new Error("DNS lookup failed");
}

/** The CNAME target of a host with its closing dot and capitals removed, or null if it has none. */
export async function cnameOf(host: string): Promise<string | null> {
  const answers = await dnsLookup(host, "CNAME");
  return answers[0] ? answers[0].replace(/\.$/, "").toLowerCase() : null;
}

export type CloudflareConfig = { token: string; zone: string; target: string };

/** The Cloudflare for SaaS settings, or null when any of the three is missing (the platform team then switches addresses on by hand). */
export function cloudflareConfig(): CloudflareConfig | null {
  const token = process.env.CF_API_TOKEN?.trim();
  const zone = process.env.CF_ZONE_ID?.trim();
  const target = process.env.CUSTOM_DOMAIN_TARGET?.trim().toLowerCase().replace(/\.$/, "");
  return token && zone && target ? { token, zone, target } : null;
}

/** Where an academy points its CNAME. Set even without Cloudflare credentials, so the instructions can be shown. */
export const domainTarget = (): string | null => process.env.CUSTOM_DOMAIN_TARGET?.trim().toLowerCase().replace(/\.$/, "") || null;

type Envelope<T> = { success?: boolean; errors?: { code?: number; message?: string }[]; result?: T };
type CfHostResult = {
  id: string; hostname: string; status?: string;
  ssl?: { status?: string; validation_errors?: { message?: string }[] };
  verification_errors?: string[];
};

const shape = (r: CfHostResult): CloudflareHost => ({
  status: r.status ?? "pending",
  sslStatus: r.ssl?.status ?? null,
  errors: [...(r.verification_errors ?? []), ...(r.ssl?.validation_errors ?? []).map((e) => e.message ?? "")].filter(Boolean),
});

function call<T>(cfg: CloudflareConfig, path: string, method: "GET" | "POST" | "DELETE", body?: unknown) {
  return getJson(`${CF}/zones/${cfg.zone}${path}`, {
    method, headers: { authorization: `Bearer ${cfg.token}`, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}),
  }, 10000) as Promise<Envelope<T>>;
}

/**
 * The address's state in Cloudflare, creating it first if it is not there yet. Cloudflare then checks the CNAME and issues the
 * certificate on its own over plain HTTP, so there is nothing more to send. Returns null when Cloudflare refused or could not be reached.
 */
export async function ensureCloudflareHost(cfg: CloudflareConfig, host: string): Promise<CloudflareHost | null> {
  try {
    const found = await call<CfHostResult[]>(cfg, `/custom_hostnames?hostname=${encodeURIComponent(host)}`, "GET");
    const existing = found.result?.find((r) => r.hostname === host);
    if (existing) return shape(existing);
    const made = await call<CfHostResult>(cfg, "/custom_hostnames", "POST", {
      hostname: host, ssl: { method: "http", type: "dv", settings: { min_tls_version: "1.2" } },
    });
    if (made.success && made.result) return shape(made.result);
    console.error("cloudflare custom hostname refused", made.errors?.map((e) => `${e.code}: ${e.message}`).join("; "));
    return null;
  } catch (e) {
    console.error("cloudflare custom hostname failed", e instanceof Error ? e.message : e);
    return null;
  }
}

/** Takes an address out of Cloudflare. Best effort: the academy's own record is already gone, so a failure here only leaves a stray entry. */
export async function removeCloudflareHost(cfg: CloudflareConfig, host: string): Promise<void> {
  try {
    const found = await call<CfHostResult[]>(cfg, `/custom_hostnames?hostname=${encodeURIComponent(host)}`, "GET");
    for (const r of found.result ?? []) if (r.hostname === host) await call(cfg, `/custom_hostnames/${r.id}`, "DELETE");
  } catch (e) {
    console.error("cloudflare custom hostname removal failed", e instanceof Error ? e.message : e);
  }
}
