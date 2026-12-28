import { describe, expect, it } from "vitest";
import { buildSitemapPaths, DISALLOWED_PATHS } from "@/lib/seo";
import robots from "@/app/robots";
import { PROGRAMS } from "@/content/programs";

const src = {
  boards: [{ slug: "wifaq", updated_at: "2026-01-01T00:00:00Z" }],
  levels: [{ slug: "aalimiyyah", board_slug: "wifaq" }],
  subjectLinks: [{ board_slug: "wifaq", level_slug: "aalimiyyah", subject_slug: "fiqh" }],
  books: [{ id: "b1", updated_at: "2026-02-01T00:00:00Z" }],
};

describe("buildSitemapPaths", () => {
  const paths = buildSitemapPaths(src).map((e) => e.path);
  it("lists every public page once per translated language (en-pk only until translations ship)", () => {
    for (const l of ["en-pk"]) {
      expect(paths).toContain(`/${l}`);
      expect(paths).toContain(`/${l}/library`);
      expect(paths).toContain(`/${l}/library/wifaq`);
      expect(paths).toContain(`/${l}/library/wifaq/aalimiyyah`);
      expect(paths).toContain(`/${l}/library/wifaq/aalimiyyah/fiqh`);
      expect(paths).toContain(`/${l}/books/b1`);
    }
    expect(paths).toContain(`/en-pk/pricing`);
    expect(paths).toContain(`/en-pk/courses`);
    for (const p of ["about", "darse-nizami", "how-it-works", "for-academies", "programs", "programs/quran-hifz", "subjects", "subjects/nahw", "guides", "faq", "glossary", "copyright", "photo-credits"]) expect(paths).toContain(`/en-pk/${p}`);
    // 4 core + 11 static pages + 10 subjects + 6 guides + 4 library/book rows, plus one page per course topic.
    expect(paths).toHaveLength(4 + 11 + 10 + 6 + 4 + PROGRAMS.length);
  });
  it("does not list untranslated languages", () => {
    expect(paths.some((p) => p.startsWith("/ur-pk") || p.startsWith("/ar"))).toBe(false);
  });
  it("never includes account, admin, auth or reader pages", () => {
    expect(paths.some((p) => /\/(account|admin|login|signup|forgot-password|reset-password|checkout|academy)|\/read$/.test(p))).toBe(false);
  });
  it("carries lastModified for boards and books", () => {
    expect(buildSitemapPaths(src).find((e) => e.path === "/en-pk/books/b1")?.lastModified).toBe("2026-02-01T00:00:00Z");
  });
});

describe("robots", () => {
  it("blocks account, admin, login, signup and the reader, and points at the sitemap", () => {
    const r = robots();
    const rule = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    for (const p of ["/*/account", "/*/admin", "/*/login", "/*/signup", "/*/books/*/read", "/*/checkout", "/*/academy"]) expect(rule.disallow).toContain(p);
    expect(DISALLOWED_PATHS).toContain("/auth/");
    expect(String(r.sitemap)).toMatch(/\/sitemap\.xml$/);
  });
});
