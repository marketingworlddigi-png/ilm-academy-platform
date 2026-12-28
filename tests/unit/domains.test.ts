import { afterEach, describe, expect, it, vi } from "vitest";
import {
  dnsRecords, isApexDomain, isPlatformHost, nextDomainState, normalizeHostname, parseHostname, platformHostOf, relativeName, routeCustomHost, txtMatches,
  type CloudflareHost, type DomainCheck,
} from "@/modules/academy-platform/domains";
import { cloudflareConfig, dnsLookup, ensureCloudflareHost, removeCloudflareHost } from "@/modules/academy-platform/domain-service";

const PLATFORM = "ilmacademy.pk";

describe("normalizeHostname", () => {
  it("reduces what a person pastes to a bare host name", () => {
    expect(normalizeHostname("  https://Learn.Noor-Academy.com/en-pk?x=1#top ")).toBe("learn.noor-academy.com");
    expect(normalizeHostname("http://learn.noor.com:8080/")).toBe("learn.noor.com");
    expect(normalizeHostname("learn.noor.com.")).toBe("learn.noor.com");
    expect(normalizeHostname("LEARN.NOOR.COM")).toBe("learn.noor.com");
  });
});

describe("parseHostname", () => {
  it("accepts an ordinary address and returns it cleaned", () => {
    expect(parseHostname("https://Learn.NoorAcademy.com/", PLATFORM)).toEqual({ ok: true, host: "learn.nooracademy.com" });
    expect(parseHostname("noor-academy.com.pk", PLATFORM)).toEqual({ ok: true, host: "noor-academy.com.pk" });
  });

  it("refuses empty, malformed and made-up addresses with a sentence", () => {
    for (const bad of ["", "   ", "noor", "noor.", ".com", "a b.com", "user@noor.com", "noor..com", "-noor.com", "noor-.com", "192.168.1.10", "noor.c", "noor.123", "ہمارا.com"]) {
      const r = parseHostname(bad, PLATFORM);
      expect(r.ok, bad).toBe(false);
      if (!r.ok) expect(r.message.length).toBeGreaterThan(20);
    }
  });

  it("refuses the platform's own address and its subdomains, so an academy cannot take them", () => {
    for (const bad of ["ilmacademy.pk", "www.ilmacademy.pk", "anything.ilmacademy.pk", "my-app.workers.dev", "preview.pages.dev"]) {
      expect(parseHostname(bad, PLATFORM).ok, bad).toBe(false);
    }
    expect(parseHostname("ilmacademy.com", PLATFORM).ok).toBe(true);
  });

  it("refuses a label longer than 63 characters and a name longer than 253", () => {
    expect(parseHostname(`${"a".repeat(64)}.com`, PLATFORM).ok).toBe(false);
    expect(parseHostname(`${"a".repeat(63)}.com`, PLATFORM).ok).toBe(true);
    expect(parseHostname(`${("a".repeat(50) + ".").repeat(5)}com`, PLATFORM).ok).toBe(false);
  });
});

describe("platformHostOf and isPlatformHost", () => {
  it("reads the host from the site URL and is calm about a missing or broken one", () => {
    expect(platformHostOf("https://ilmacademy.pk/")).toBe("ilmacademy.pk");
    expect(platformHostOf("http://localhost:3000")).toBe("localhost");
    expect(platformHostOf("not a url")).toBeNull();
    expect(platformHostOf(undefined)).toBeNull();
  });

  it("treats the platform, development hosts and previews as not an academy's", () => {
    for (const h of ["localhost", "localhost:3000", "127.0.0.1", "10.0.0.5:3000", "[::1]:3000", "app.localhost", "x.workers.dev", "y.pages.dev", "ilmacademy.pk", "www.ilmacademy.pk", "ILMACADEMY.PK:443", "", "intranet"]) {
      expect(isPlatformHost(h, PLATFORM), h).toBe(true);
    }
  });

  it("treats any other address as one to look up", () => {
    for (const h of ["learn.noor.com", "noor-academy.com.pk", "ilmacademy.com", "notilmacademy.pk", "ilmacademy.pk.evil.com"]) {
      expect(isPlatformHost(h, PLATFORM), h).toBe(false);
    }
  });

  it("still ignores development hosts when the platform host is unknown", () => {
    expect(isPlatformHost("localhost:3000", null)).toBe(true);
    expect(isPlatformHost("learn.noor.com", null)).toBe(false);
  });
});

describe("isApexDomain and relativeName", () => {
  it("tells a main domain from a subdomain, including the Pakistani registries", () => {
    expect(isApexDomain("noor.com")).toBe(true);
    expect(isApexDomain("noor.com.pk")).toBe(true);
    expect(isApexDomain("learn.noor.com")).toBe(false);
    expect(isApexDomain("learn.noor.com.pk")).toBe(false);
    expect(isApexDomain("www.noor.com")).toBe(false);
  });

  it("gives the name to type at the registrar", () => {
    expect(relativeName("learn.noor.com", "learn.noor.com")).toBe("learn");
    expect(relativeName("_ilm-verify.learn.noor.com", "learn.noor.com")).toBe("_ilm-verify.learn");
    expect(relativeName("noor.com", "noor.com")).toBe("@");
    expect(relativeName("_ilm-verify.noor.com", "noor.com")).toBe("_ilm-verify");
    expect(relativeName("_ilm-verify.learn.noor.com.pk", "learn.noor.com.pk")).toBe("_ilm-verify.learn");
    expect(relativeName("noor.com.pk", "noor.com.pk")).toBe("@");
  });
});

describe("dnsRecords", () => {
  const token = "ilm-verify-0123456789abcdef0123456789abcdef";
  it("lists the proof record and, once there is a target, the CNAME", () => {
    expect(dnsRecords("learn.noor.com", token, "customers.ilmacademy.pk")).toEqual([
      expect.objectContaining({ type: "TXT", name: "_ilm-verify.learn.noor.com", value: token }),
      expect.objectContaining({ type: "CNAME", name: "learn.noor.com", value: "customers.ilmacademy.pk" }),
    ]);
    expect(dnsRecords("learn.noor.com", token, null).map((r) => r.type)).toEqual(["TXT"]);
  });
});

describe("txtMatches", () => {
  const token = "ilm-verify-0123456789abcdef0123456789abcdef";
  it("finds the token however the resolver quotes it", () => {
    expect(txtMatches([`"${token}"`], token)).toBe(true);
    expect(txtMatches([token], token)).toBe(true);
    expect(txtMatches(['"v=spf1 -all"', `"${token}"`], token)).toBe(true);
    expect(txtMatches([`"ilm-verify-0123456789abcdef" "0123456789abcdef"`], token)).toBe(true);
  });
  it("does not match a different or partial value", () => {
    expect(txtMatches([], token)).toBe(false);
    expect(txtMatches([`"${token}x"`], token)).toBe(false);
    expect(txtMatches([`"x${token}"`], token)).toBe(false);
    expect(txtMatches(['"ilm-verify-ffffffffffffffffffffffffffffffff"'], token)).toBe(false);
  });
});

describe("nextDomainState", () => {
  const base: DomainCheck = { txtFound: true, cloudflare: "off", cnameOk: null, target: "customers.ilmacademy.pk" };
  const cf = (status: string, sslStatus: string | null, errors: string[] = []): CloudflareHost => ({ status, sslStatus, errors });

  it("stays pending, with advice, while the proof record is missing", () => {
    const s = nextDomainState({ ...base, txtFound: false, cloudflare: cf("active", "active") });
    expect(s.status).toBe("pending");
    expect(s.error).toMatch(/verification record/);
  });

  it("is confirmed and waits for the platform team when Cloudflare is not connected", () => {
    expect(nextDomainState(base)).toEqual({ status: "verified", error: null });
  });

  it("is live only when both the address and its certificate are active", () => {
    expect(nextDomainState({ ...base, cloudflare: cf("active", "active") })).toEqual({ status: "active", error: null });
    expect(nextDomainState({ ...base, cloudflare: cf("active", "pending_validation") }).status).toBe("verified");
    expect(nextDomainState({ ...base, cloudflare: cf("pending", "active") }).status).toBe("verified");
    expect(nextDomainState({ ...base, cloudflare: cf("pending", null) }).status).toBe("verified");
  });

  it("fails on a timeout, with Cloudflare's own words when it gave any", () => {
    const s = nextDomainState({ ...base, cloudflare: cf("pending", "validation_timed_out", ["CNAME not found"]) });
    expect(s).toEqual({ status: "failed", error: "CNAME not found" });
    expect(nextDomainState({ ...base, cloudflare: cf("pending", "issuance_timed_out") }).error).toMatch(/customers\.ilmacademy\.pk/);
    expect(nextDomainState({ ...base, cloudflare: cf("blocked", null) }).status).toBe("failed");
  });

  it("explains a wrong CNAME while the certificate is not issued yet, but never blocks a live one", () => {
    const waiting = nextDomainState({ ...base, cloudflare: cf("pending", "pending_validation"), cnameOk: false });
    expect(waiting.status).toBe("verified");
    expect(waiting.error).toMatch(/CNAME/);
    expect(nextDomainState({ ...base, cloudflare: cf("active", "active"), cnameOk: false }).status).toBe("active");
  });

  it("reports an unreachable Cloudflare as a thing to retry, not as a failure", () => {
    const s = nextDomainState({ ...base, cloudflare: "error" });
    expect(s.status).toBe("verified");
    expect(s.error).toMatch(/try again/i);
  });

  it("keeps a long error to what fits the database column", () => {
    expect(nextDomainState({ ...base, cloudflare: cf("pending", "issuance_timed_out", ["x".repeat(900)]) }).error!.length).toBeLessThanOrEqual(280);
  });
});

describe("routeCustomHost", () => {
  it("sends the bare address to the default language", () => {
    expect(routeCustomHost("/", "noor")).toEqual({ kind: "redirect", to: "/en-pk" });
  });
  it("shows the academy's page at the language root", () => {
    expect(routeCustomHost("/en-pk", "noor")).toEqual({ kind: "rewrite", to: "/en-pk/a/noor" });
    expect(routeCustomHost("/ur-pk/", "noor")).toEqual({ kind: "rewrite", to: "/ur-pk/a/noor" });
    expect(routeCustomHost("/ar", "noor")).toEqual({ kind: "rewrite", to: "/ar/a/noor" });
  });
  it("leaves every other path to the platform's normal pages", () => {
    for (const p of ["/en-pk/a/noor", "/en-pk/login", "/en-pk/courses/x/y", "/learn", "/fr", "/fr/", "/en-pk/a"]) {
      expect(routeCustomHost(p, "noor"), p).toEqual({ kind: "pass" });
    }
  });
});

describe("Cloudflare and DNS calls", () => {
  const cfg = { token: "tok", zone: "zone1", target: "customers.ilmacademy.pk" };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it("reads Cloudflare settings only when all three are present", () => {
    vi.stubEnv("CF_API_TOKEN", ""); vi.stubEnv("CF_ZONE_ID", ""); vi.stubEnv("CUSTOM_DOMAIN_TARGET", "");
    expect(cloudflareConfig()).toBeNull();
    vi.stubEnv("CF_API_TOKEN", "t"); vi.stubEnv("CF_ZONE_ID", "z");
    expect(cloudflareConfig()).toBeNull();
    vi.stubEnv("CUSTOM_DOMAIN_TARGET", "Customers.IlmAcademy.pk.");
    expect(cloudflareConfig()).toEqual({ token: "t", zone: "z", target: "customers.ilmacademy.pk" });
  });

  it("looks up TXT answers and ignores other record types", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ Answer: [{ type: 5, data: "x.example." }, { type: 16, data: '"abc"' }] })));
    await expect(dnsLookup("_ilm-verify.learn.noor.com", "TXT")).resolves.toEqual(['"abc"']);
  });

  it("falls back to the second resolver and throws only when both fail", async () => {
    const f = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(json({ Answer: [{ type: 16, data: '"ok"' }] }));
    vi.stubGlobal("fetch", f);
    await expect(dnsLookup("a.example.com", "TXT")).resolves.toEqual(['"ok"']);
    expect(String(f.mock.calls[1][0])).toContain("dns.google");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    await expect(dnsLookup("a.example.com", "TXT")).rejects.toThrow("down");
  });

  it("returns an existing Cloudflare address without creating another", async () => {
    const f = vi.fn(async () => json({ success: true, result: [{ id: "h1", hostname: "learn.noor.com", status: "active", ssl: { status: "active" } }] }));
    vi.stubGlobal("fetch", f);
    await expect(ensureCloudflareHost(cfg, "learn.noor.com")).resolves.toEqual({ status: "active", sslStatus: "active", errors: [] });
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/zones/zone1/custom_hostnames?hostname=learn.noor.com");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok");
  });

  it("creates a missing address with HTTP validation", async () => {
    const f = vi.fn()
      .mockResolvedValueOnce(json({ success: true, result: [] }))
      .mockResolvedValueOnce(json({ success: true, result: { id: "h2", hostname: "learn.noor.com", status: "pending", ssl: { status: "pending_validation", validation_errors: [{ message: "waiting for CNAME" }] } } }));
    vi.stubGlobal("fetch", f);
    await expect(ensureCloudflareHost(cfg, "learn.noor.com")).resolves.toEqual({ status: "pending", sslStatus: "pending_validation", errors: ["waiting for CNAME"] });
    const [, init] = f.mock.calls[1] as unknown as [string, RequestInit];
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ hostname: "learn.noor.com", ssl: { method: "http", type: "dv", settings: { min_tls_version: "1.2" } } });
  });

  it("returns null when Cloudflare refuses or cannot be reached, and says so in the log without the token", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(json({ success: true, result: [] }))
      .mockResolvedValueOnce(json({ success: false, errors: [{ code: 1406, message: "Duplicate custom hostname found." }] }, 400)));
    await expect(ensureCloudflareHost(cfg, "learn.noor.com")).resolves.toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network")));
    await expect(ensureCloudflareHost(cfg, "learn.noor.com")).resolves.toBeNull();
    expect(JSON.stringify(log.mock.calls)).not.toContain("tok");
  });

  it("removes only the matching address", async () => {
    const f = vi.fn()
      .mockResolvedValueOnce(json({ success: true, result: [{ id: "h1", hostname: "learn.noor.com" }, { id: "h9", hostname: "learn.noor.com.evil.test" }] }))
      .mockResolvedValueOnce(json({ success: true, result: { id: "h1" } }));
    vi.stubGlobal("fetch", f);
    await removeCloudflareHost(cfg, "learn.noor.com");
    expect(f).toHaveBeenCalledTimes(2);
    const [url, init] = f.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toContain("/custom_hostnames/h1");
    expect(init.method).toBe("DELETE");
  });

  it("does not throw when removal fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network")));
    await expect(removeCloudflareHost(cfg, "learn.noor.com")).resolves.toBeUndefined();
  });
});
