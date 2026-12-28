// An academy's own web address (learn.youracademy.com). The rules that need no network and no database live here so they can be
// tested on their own: cleaning what a person typed, the DNS records to add, how a check turns into a state, and how a request on
// the academy's own address is routed. The lookups themselves are in domain-service.ts; the state is stored by migration 35.
import { defaultLocale, isLocale } from "@/lib/i18n/config";

/** The same pattern migration 35 enforces: dotted labels, a letter-led last label, 253 characters at most. */
export const HOSTNAME_PATTERN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,23}[a-z0-9]$/;

export type DomainStatus = "pending" | "verified" | "active" | "failed";

export type DomainRow = {
  hostname: string; verify_token: string; status: DomainStatus; last_error: string | null;
  checked_at: string | null; verified_at: string | null; activated_at: string | null;
};

/** Registries where the academy's own name sits one label lower, so "academy.com.pk" is a main domain, not a subdomain. */
const SECOND_LEVEL = new Set([
  "com.pk", "org.pk", "net.pk", "edu.pk", "gov.pk", "ac.pk", "co.uk", "org.uk", "ac.uk", "com.au", "co.in", "com.bd", "co.za", "com.sa", "com.eg",
]);

/** The address as a person typed it, reduced to a bare host name: no https://, path, port, spaces, capitals or closing dot. */
export function normalizeHostname(input: string): string {
  return input.trim().toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.+$/, "");
}

/** The host name of the platform's own site (from NEXT_PUBLIC_SITE_URL), or null when that is not a usable URL. */
export function platformHostOf(siteUrl: string | undefined | null): string | null {
  try { return siteUrl ? new URL(siteUrl).hostname.toLowerCase() : null; } catch { return null; }
}

/**
 * True for a host that is the platform itself or a place it runs during development, so a request there is never looked up as an
 * academy: localhost, bare names, IP addresses, workers.dev and pages.dev previews, the platform's own host and its subdomains.
 */
export function isPlatformHost(host: string, platformHost: string | null): boolean {
  const h = host.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.+$/, "");
  if (!h || !h.includes(".") || h.includes(":") || h.includes("[")) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.endsWith(".localhost")) return true;
  if (h.endsWith(".workers.dev") || h.endsWith(".pages.dev")) return true;
  return !!platformHost && (h === platformHost || h === `www.${platformHost}` || h.endsWith(`.${platformHost}`));
}

export type HostnameResult = { ok: true; host: string } | { ok: false; message: string };

/** What an academy typed into the address box: a clean host name, or a sentence saying what is wrong. */
export function parseHostname(input: string, platformHost: string | null): HostnameResult {
  const host = normalizeHostname(input);
  if (!host) return { ok: false, message: "Enter the address you want to use, for example learn.youracademy.com." };
  if (host.length > 253 || !HOSTNAME_PATTERN.test(host)) {
    return { ok: false, message: "That does not look like a web address. Enter only the address, for example learn.youracademy.com." };
  }
  if (isPlatformHost(host, platformHost)) return { ok: false, message: "That address belongs to the platform. Use an address on a domain you own." };
  return { ok: true, host };
}

/** The domain a person buys: example.com, or academy.com.pk where the registry sits one label higher. */
function rootOf(host: string): string {
  const p = host.split(".");
  return p.length >= 3 && SECOND_LEVEL.has(p.slice(-2).join(".")) ? p.slice(-3).join(".") : p.slice(-2).join(".");
}

/** A main domain (youracademy.com) rather than a subdomain (learn.youracademy.com). Many registrars cannot point a main domain with a CNAME. */
export const isApexDomain = (host: string): boolean => host === rootOf(host);

export type DnsRecord = { type: "TXT" | "CNAME"; name: string; value: string; purpose: string };

/** The two records an academy adds where it bought its domain. The CNAME is left out until the platform has a target to point at. */
export function dnsRecords(host: string, token: string, target: string | null): DnsRecord[] {
  const records: DnsRecord[] = [{ type: "TXT", name: `_ilm-verify.${host}`, value: token, purpose: "Shows that the domain is yours." }];
  if (target) records.push({ type: "CNAME", name: host, value: target, purpose: "Sends visitors to your academy." });
  return records;
}

/** The part of a record name to type at the registrar, which usually wants the name without the domain on the end ("@" for the domain itself). */
export function relativeName(recordName: string, host: string): string {
  const root = rootOf(host);
  if (recordName === root) return "@";
  return recordName.endsWith(`.${root}`) ? recordName.slice(0, -(root.length + 1)) : recordName;
}

/** True when one of a name's TXT answers is exactly the token (quotes and the split a long value gets are ignored). */
export function txtMatches(answers: string[], token: string): boolean {
  return answers.some((a) => a.replace(/"\s*"/g, "").replace(/^"|"$/g, "").trim() === token);
}

export type CloudflareHost = { status: string; sslStatus: string | null; errors: string[] };

export type DomainCheck = {
  /** The verification record was found in DNS. */
  txtFound: boolean;
  /** "off": the platform has no Cloudflare connection; "error": it could not be reached this time. */
  cloudflare: "off" | "error" | CloudflareHost;
  /** Whether the academy's CNAME points at the platform's target; null when it could not be told. Only used for a hint. */
  cnameOk: boolean | null;
  target: string | null;
};

const DEAD = /(timed_out|expired|deleted|blocked|moved|inactive)$/;

/** What a check means for the address: its new state and, when it is not live yet, one sentence on what to do. */
export function nextDomainState(c: DomainCheck): { status: DomainStatus; error: string | null } {
  if (!c.txtFound) {
    return {
      status: "pending",
      error: "We could not find the verification record yet. DNS changes can take a few minutes, sometimes a few hours. Check again later.",
    };
  }
  if (c.cloudflare === "off") return { status: "verified", error: null };
  if (c.cloudflare === "error") return { status: "verified", error: "We could not reach the certificate service just now. Try again in a minute." };
  const { status, sslStatus, errors } = c.cloudflare;
  if (status === "active" && sslStatus === "active") return { status: "active", error: null };
  if (DEAD.test(status) || (sslStatus && DEAD.test(sslStatus))) {
    return {
      status: "failed",
      error: errors[0]?.slice(0, 280) ?? `The secure certificate could not be issued. Check that the CNAME record points to ${c.target ?? "the address above"}, then check again.`,
    };
  }
  if (c.cnameOk === false) {
    return { status: "verified", error: `Your domain is confirmed. The CNAME record does not point to ${c.target ?? "the address above"} yet, so the secure certificate cannot be issued.` };
  }
  return { status: "verified", error: null };
}

export type HostRoute = { kind: "redirect"; to: string } | { kind: "rewrite"; to: string } | { kind: "pass" };

/**
 * A request on an academy's own address. The address itself shows the academy's page: "/" goes to the default language and
 * "/en-pk" (any language) is the academy page, as if the visitor had asked for /en-pk/a/<slug>. Every other path is the platform's
 * normal one (sign in, classroom, certificates), served from the same address so a student never leaves the academy's name.
 */
export function routeCustomHost(pathname: string, slug: string): HostRoute {
  if (pathname === "/") return { kind: "redirect", to: `/${defaultLocale}` };
  const m = /^\/([^/]+)\/?$/.exec(pathname);
  if (m && isLocale(m[1])) return { kind: "rewrite", to: `/${m[1]}/a/${slug}` };
  return { kind: "pass" };
}

export const STATUS_LABEL: Record<DomainStatus, string> = {
  pending: "Waiting for your DNS records", verified: "Confirmed, switching on", active: "Live", failed: "Needs attention",
};
