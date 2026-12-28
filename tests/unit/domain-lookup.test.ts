import { describe, expect, it, vi } from "vitest";
import { createHostResolver } from "@/modules/academy-platform/domain-lookup";
import { alternatesOnHost } from "@/lib/seo";

const base = { supabaseUrl: "https://proj.supabase.co", publishableKey: "sb_publishable_x", platformHost: "ilm.example.com" };

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("createHostResolver", () => {
  it("never looks up the platform's own hosts, previews or local development", async () => {
    const fetchImpl = vi.fn();
    const resolve = createHostResolver({ ...base, fetchImpl });
    for (const h of ["ilm.example.com", "www.ilm.example.com", "localhost:3000", "app.workers.dev", "x.pages.dev", "127.0.0.1:3000", "", null, undefined]) {
      expect(await resolve(h)).toBeNull();
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("does nothing without Supabase settings", async () => {
    const fetchImpl = vi.fn();
    expect(await createHostResolver({ ...base, supabaseUrl: undefined, fetchImpl })("learn.noor.pk")).toBeNull();
    expect(await createHostResolver({ ...base, publishableKey: undefined, fetchImpl })("learn.noor.pk")).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("asks resolve_domain with the normalised host and returns the slug", async () => {
    const fetchImpl = vi.fn(async () => reply("noor-academy"));
    const resolve = createHostResolver({ ...base, fetchImpl });
    expect(await resolve("Learn.Noor.PK:443")).toBe("noor-academy");
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://proj.supabase.co/rest/v1/rpc/resolve_domain");
    expect(JSON.parse(init.body as string)).toEqual({ p_hostname: "learn.noor.pk" });
    expect((init.headers as Record<string, string>).apikey).toBe("sb_publishable_x");
  });

  it("remembers answers, and remembers that a host has no academy", async () => {
    let t = 0;
    const fetchImpl = vi.fn(async (_u: unknown, init?: RequestInit) => reply(JSON.parse(init!.body as string).p_hostname === "learn.noor.pk" ? "noor" : null));
    const resolve = createHostResolver({ ...base, fetchImpl: fetchImpl as unknown as typeof fetch, now: () => t });
    expect(await resolve("learn.noor.pk")).toBe("noor");
    expect(await resolve("other.example.org")).toBeNull();
    expect(await resolve("learn.noor.pk")).toBe("noor");
    expect(await resolve("other.example.org")).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    t += 61_000;
    expect(await resolve("learn.noor.pk")).toBe("noor");
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("shares one lookup between simultaneous requests", async () => {
    const fetchImpl = vi.fn(async () => reply("noor"));
    const resolve = createHostResolver({ ...base, fetchImpl });
    const all = await Promise.all([resolve("learn.noor.pk"), resolve("learn.noor.pk"), resolve("learn.noor.pk")]);
    expect(all).toEqual(["noor", "noor", "noor"]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("ignores an answer that is not a plausible slug", async () => {
    for (const bad of [42, { slug: "x" }, "Bad Slug", "../etc", ""]) {
      const resolve = createHostResolver({ ...base, fetchImpl: vi.fn(async () => reply(bad)) });
      expect(await resolve("learn.noor.pk")).toBeNull();
    }
  });

  it("serves the platform when the lookup fails, and does not ask again for a few seconds", async () => {
    let t = 0;
    const fetchImpl = vi.fn(async () => { throw new Error("network down"); });
    const resolve = createHostResolver({ ...base, fetchImpl, now: () => t });
    expect(await resolve("learn.noor.pk")).toBeNull();
    expect(await resolve("learn.noor.pk")).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    t += 6_000;
    expect(await resolve("learn.noor.pk")).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("treats an HTTP error like a failure", async () => {
    const resolve = createHostResolver({ ...base, fetchImpl: vi.fn(async () => reply({ message: "boom" }, 500)) });
    expect(await resolve("learn.noor.pk")).toBeNull();
  });

  it("keeps an address that was working through a short outage", async () => {
    let t = 0;
    let down = false;
    const fetchImpl = vi.fn(async () => { if (down) throw new Error("down"); return reply("noor"); });
    const resolve = createHostResolver({ ...base, fetchImpl, now: () => t });
    expect(await resolve("learn.noor.pk")).toBe("noor");
    down = true;
    t += 61_000;
    expect(await resolve("learn.noor.pk")).toBe("noor");
  });

  it("holds a bounded number of hosts", async () => {
    const fetchImpl = vi.fn(async () => reply(null));
    const resolve = createHostResolver({ ...base, fetchImpl, maxEntries: 3 });
    for (let i = 0; i < 10; i++) await resolve(`h${i}.example.org`);
    expect(fetchImpl).toHaveBeenCalledTimes(10);
    await resolve("h9.example.org");
    expect(fetchImpl).toHaveBeenCalledTimes(10);
    await resolve("h0.example.org");
    expect(fetchImpl).toHaveBeenCalledTimes(11);
  });
});

describe("alternatesOnHost", () => {
  it("points the canonical and the language alternates at the academy's own address", () => {
    const a = alternatesOnHost("en-pk", "learn.noor.pk");
    expect(a.canonical).toBe("https://learn.noor.pk/en-pk");
    expect(a.languages["x-default"]).toBe("https://learn.noor.pk/en-pk");
    expect(Object.values(a.languages).every((u) => u.startsWith("https://learn.noor.pk/"))).toBe(true);
  });
});
