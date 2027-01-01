import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Some site constants are fixed when a module loads (see lib/schema.ts), so the mode is set before any import runs.
vi.hoisted(() => { process.env.NEXT_PUBLIC_SITE_MODE = "academy"; });
import { NextRequest } from "next/server";
import { academyRoute, isPrivatePath, OTHER_LANGUAGES_SHOWN, PLATFORM_ONLY_SEGMENTS } from "@/lib/site-routes";
import { alternatesFor, buildAcademySitemap, disallowedPaths, sitemapMode } from "@/lib/seo";
import { hasRealSiteUrl, indexingAllowed } from "@/lib/site-mode";
import { href } from "@/lib/i18n/config";
import { middleware } from "@/middleware";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

/**
 * The academy site hides the platform (library, books, other academies, plans, academy sign-up) without deleting it.
 * Hidden pages answer 404 and are in no list, and the signed-in areas carry noindex. These tests describe that promise.
 */
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SITE_MODE", "academy");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://academy.example");
  vi.stubEnv("ALLOW_PLATFORM_INDEXING", "");
  vi.stubEnv("ALLOW_INDEXING", "1"); // launched; the pre-launch behaviour has its own tests below
});
afterEach(() => vi.unstubAllEnvs());

describe("academyRoute", () => {
  it("hides every platform section, with or without a language prefix", () => {
    for (const seg of PLATFORM_ONLY_SEGMENTS) {
      expect(academyRoute(`/${seg}`).kind, seg).toBe("hidden");
      expect(academyRoute(`/${seg}/x/y`).kind, seg).toBe("hidden");
      expect(academyRoute(`/en-pk/${seg}`).kind, seg).toBe("hidden");
      expect(academyRoute(`/ur-pk/${seg}/x`).kind, seg).toBe("hidden");
      expect(academyRoute(`/ar/${seg}`).kind, seg).toBe("hidden");
    }
  });

  it("hides the academy sign-up but not an academy's own dashboard", () => {
    expect(academyRoute("/academy/register").kind).toBe("hidden");
    expect(academyRoute("/en-pk/academy/register").kind).toBe("hidden");
    expect(academyRoute("/en-pk/academy/some-academy").kind).toBe("redirect");
  });

  it("serves the public pages at the site root and sends the old prefixed address there", () => {
    expect(academyRoute("/")).toEqual({ kind: "rewrite", to: "/en-pk" });
    expect(academyRoute("/fees")).toEqual({ kind: "rewrite", to: "/en-pk/fees" });
    expect(academyRoute("/free-trial")).toEqual({ kind: "rewrite", to: "/en-pk/free-trial" });
    expect(academyRoute("/en-pk")).toEqual({ kind: "redirect", to: "/" });
    expect(academyRoute("/en-pk/fees")).toEqual({ kind: "redirect", to: "/fees" });
  });

  it("serves the course pages from the folder the platform calls programs", () => {
    expect(academyRoute("/courses")).toEqual({ kind: "rewrite", to: "/en-pk/programs" });
    expect(academyRoute("/courses/tajweed")).toEqual({ kind: "rewrite", to: "/en-pk/programs/tajweed" });
    expect(academyRoute("/programs/tajweed")).toEqual({ kind: "redirect", to: "/courses/tajweed" });
    expect(academyRoute("/en-pk/programs")).toEqual({ kind: "redirect", to: "/courses" });
  });

  it("sends every Urdu and Arabic address to the English page, signed-in areas included (the languages are switched off, not deleted)", () => {
    expect(OTHER_LANGUAGES_SHOWN).toBe(false);
    expect(academyRoute("/ur-pk")).toEqual({ kind: "redirect", to: "/" });
    expect(academyRoute("/ar/fees")).toEqual({ kind: "redirect", to: "/fees" });
    expect(academyRoute("/ur-pk/login")).toEqual({ kind: "redirect", to: "/login" });
    expect(academyRoute("/ar/learn/x")).toEqual({ kind: "redirect", to: "/learn/x" });
    expect(academyRoute("/ar/account")).toEqual({ kind: "redirect", to: "/account" });
    expect(academyRoute("/ur-pk/courses/an-academy/a-course")).toEqual({ kind: "redirect", to: "/courses/an-academy/a-course" });
    // The English signed-in pages still work at the site root.
    expect(academyRoute("/login")).toEqual({ kind: "rewrite", to: "/en-pk/login" });
  });

  it("keeps the query string when it sends an Urdu or Arabic address to English", async () => {
    const res = await middleware(new NextRequest("https://academy.example/ur-pk/login?next=%2Flearn"));
    expect(res.status).toBe(308);
    expect(new URL(res.headers.get("location")!).pathname + new URL(res.headers.get("location")!).search).toBe("/login?next=%2Flearn");
  });

  it("treats an enrolled student's course page as private but the public course pages as public", () => {
    expect(isPrivatePath(["courses", "an-academy", "a-course"])).toBe(true);
    expect(isPrivatePath(["courses", "tajweed"])).toBe(false);
    expect(isPrivatePath(["courses"])).toBe(false);
    expect(isPrivatePath(["admin"])).toBe(true);
    expect(isPrivatePath(["my-classes"])).toBe(true);
    expect(isPrivatePath(["my-classes", "a-batch", "attendance", "a-session"])).toBe(true);
    expect(isPrivatePath(["join"])).toBe(true);
    expect(isPrivatePath(["join", "00000000-0000-4000-8000-0000000000aa"])).toBe(true);
    expect(isPrivatePath(["academy", "x"])).toBe(true);
    expect(isPrivatePath(["fees"])).toBe(false);
  });
});

describe("href in academy mode", () => {
  it("gives the English public pages their root address", () => {
    expect(href("en-pk", "/fees")).toBe("/fees");
    expect(href("en-pk", "/")).toBe("/");
  });
  it("keeps the old prefixed address in platform mode", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_MODE", "platform");
    expect(href("en-pk", "/library")).toBe("/en-pk/library");
  });
});

describe("the middleware", () => {
  const ask = (path: string) => middleware(new NextRequest(`http://localhost:3000${path}`, { headers: { host: "localhost:3000" } }));

  it("answers 404 with noindex for a platform page", async () => {
    for (const p of ["/library", "/library/wifaq", "/books/abc", "/pricing", "/subjects", "/darse-nizami", "/for-academies", "/academy/register", "/search", "/en-pk/library", "/ur-pk/pricing"]) {
      const res = await ask(p);
      expect(res.status, p).toBe(404);
      expect(res.headers.get("x-robots-tag"), p).toBe("noindex, nofollow");
    }
  });

  it("redirects the prefixed English address to the root address with a permanent redirect", async () => {
    const res = await ask("/en-pk/fees");
    expect(res.status).toBe(308);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/fees");
  });

  it("serves a public page without a noindex header", async () => {
    for (const p of ["/", "/courses", "/courses/tajweed", "/fees", "/free-trial"]) {
      const res = await ask(p);
      expect(res.status, p).toBe(200);
      expect(res.headers.get("x-robots-tag"), p).toBeNull();
    }
  });

  it("marks the signed-in areas noindex", async () => {
    for (const p of ["/login", "/signup", "/account", "/admin", "/academy/some-academy", "/learn"]) {
      const res = await ask(p);
      expect(res.headers.get("x-robots-tag"), p).toBe("noindex, nofollow");
    }
  });
});

describe("before launch", () => {
  const ask = (path: string) => middleware(new NextRequest(`http://localhost:3000${path}`, { headers: { host: "localhost:3000" } }));

  it("is not indexable until the owner sets ALLOW_INDEXING=1 and a real site address", async () => {
    vi.stubEnv("ALLOW_INDEXING", "");
    expect(indexingAllowed()).toBe(false);
    for (const p of ["/", "/fees", "/courses/tajweed", "/guides"]) {
      const res = await ask(p);
      expect(res.headers.get("x-robots-tag"), p).toBe("noindex, nofollow");
    }
    expect(sitemapMode()).toBe("none");
    expect(await sitemap()).toEqual([]);
  });

  it("stays closed when the flag is set but the address is a preview address", () => {
    vi.stubEnv("ALLOW_INDEXING", "1");
    for (const url of ["", "http://localhost:3000", "http://127.0.0.1:3000", "https://192.168.1.4", "not a url", "ftp://academy.example", "https://academy"]) {
      vi.stubEnv("NEXT_PUBLIC_SITE_URL", url);
      expect(hasRealSiteUrl(), url).toBe(false);
      expect(indexingAllowed(), url).toBe(false);
    }
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://academy.example");
    expect(indexingAllowed()).toBe(true);
  });
});

describe("what the search engines are told", () => {
  it("lists only academy pages in the sitemap, none of them hidden", () => {
    const paths = buildAcademySitemap().map((e) => e.path);
    expect(paths).toContain("/");
    expect(paths).toContain("/courses");
    expect(paths).toContain("/fees");
    expect(paths.length).toBeGreaterThan(40);
    expect(new Set(paths).size).toBe(paths.length);
    for (const p of paths) {
      expect(academyRoute(p).kind, p).toBe("rewrite");
      expect(p).not.toMatch(/^\/(en-pk|ur-pk|ar)(\/|$)/);
    }
  });

  it("serves that sitemap, and an empty one in platform mode until indexing is allowed on purpose", async () => {
    const academy = await sitemap();
    expect(academy.map((e) => e.url)).toContain("https://academy.example/fees");
    expect(academy.some((e) => /\/(library|books|pricing|subjects|for-academies)(\/|$)/.test(e.url))).toBe(false);

    vi.stubEnv("NEXT_PUBLIC_SITE_MODE", "platform");
    expect(sitemapMode()).toBe("none");
    expect(await sitemap()).toEqual([]);
    vi.stubEnv("ALLOW_PLATFORM_INDEXING", "1");
    expect(sitemapMode()).toBe("platform");
  });

  it("indexes English only even after launch: no Urdu or Arabic address is listed, and each one is sent to its English page", async () => {
    expect(indexingAllowed()).toBe(true);
    const urls = (await sitemap()).map((e) => new URL(e.url).pathname);
    expect(urls.length).toBeGreaterThan(40);
    expect(urls.filter((p) => /^\/(ur-pk|ar|en-pk)(\/|$)/.test(p))).toEqual([]);

    for (const p of ["/ur-pk", "/ur-pk/fees", "/ur-pk/courses/tajweed", "/ur-pk/free-trial", "/ar", "/ar/fees", "/ar/courses", "/ar/enroll"]) {
      const res = await middleware(new NextRequest(`http://localhost:3000${p}`, { headers: { host: "localhost:3000" } }));
      expect(res.status, p).toBe(308);
      expect(new URL(res.headers.get("location")!).pathname, p).not.toMatch(/^\/(ur-pk|ar)(\/|$)/);
    }

    // The page a search engine reaches names no other language, so there is nothing to index but the English page.
    for (const l of ["en-pk", "ur-pk", "ar"] as const) {
      expect(alternatesFor(l, "/fees").languages, l).toEqual({});
      expect(alternatesFor(l, "/fees").canonical, l).toBe("https://academy.example/fees");
    }
  });

  it("keeps the signed-in areas out of robots.txt without blocking the hidden pages, so a crawler can read their noindex", () => {
    const off = disallowedPaths();
    for (const p of ["/login", "/account", "/admin", "/academy", "/learn", "/my-classes", "/join", "/api/", "/auth/"]) expect(off).toContain(p);
    for (const seg of PLATFORM_ONLY_SEGMENTS) expect(off.filter((p) => p === `/${seg}` || p.includes(`/${seg}/`) || p.endsWith(`/${seg}`)), seg).toEqual([]);
    const r = robots();
    expect(r.sitemap).toBe("https://academy.example/sitemap.xml");
    expect(JSON.stringify(r.rules)).toContain("GPTBot");
  });
});
