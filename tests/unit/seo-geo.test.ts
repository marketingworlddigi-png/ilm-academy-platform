import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import { AI_CRAWLERS, DISALLOWED_PATHS } from "@/lib/seo";
import { buildLlmsFullTxt, buildLlmsTxt } from "@/lib/llms";
import { articleLd, courseLd, faqLd, organizationLd, webPageLd, websiteLd } from "@/lib/schema";

describe("schema builders", () => {
  it("describes the organisation once and gives every other entity a reference to it", () => {
    const org = organizationLd();
    expect(org["@type"]).toContain("EducationalOrganization");
    expect(org["@id"]).toMatch(/\/#organization$/);
    expect(websiteLd("en-pk").publisher).toEqual({ "@id": org["@id"] });
    expect(webPageLd({ locale: "en-pk", path: "/about", name: "About", description: "d" }).publisher).toEqual({ "@id": org["@id"] });
    expect(articleLd({ locale: "en-pk", path: "/guides/x", headline: "H" }).author).toEqual({ "@id": org["@id"] });
  });

  it("does not invent ratings, addresses, phone numbers or social profiles", () => {
    const all = JSON.stringify([
      organizationLd(), websiteLd("en-pk"),
      webPageLd({ locale: "en-pk", path: "/", name: "n", description: "d" }),
      articleLd({ locale: "en-pk", path: "/guides/x", headline: "h" }),
      courseLd({ locale: "en-pk", path: "/courses/a/b", name: "n", description: "d", academyName: "A" }),
    ]);
    for (const key of ["aggregateRating", "review", "telephone", "address", "sameAs", "contactPoint"]) expect(all).not.toContain(`"${key}"`);
  });

  it("points the sitelinks search box at the locale's own search page", () => {
    const action = websiteLd("ur-pk").potentialAction!;
    expect(action.target.urlTemplate).toContain("/ur-pk/search?q={search_term_string}");
  });

  it("marks the headline and quick answer as speakable and carries the locale and a modified date", () => {
    const page = webPageLd({ locale: "ar", path: "/about", name: "n", description: "d", type: "AboutPage" });
    expect(page["@type"]).toBe("AboutPage");
    expect(page.inLanguage).toBe("ar");
    expect(page.speakable.cssSelector).toEqual(["h1", ".quick-answer"]);
    expect(page.dateModified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(page.url).toContain("/ar/about");
  });

  it("adds an item list only when items are given", () => {
    expect("mainEntity" in webPageLd({ locale: "en-pk", path: "/library", name: "n", description: "d" })).toBe(false);
    const list = webPageLd({ locale: "en-pk", path: "/library", name: "n", description: "d", items: [{ name: "A", path: "/a" }, { name: "B", path: "/b" }] });
    expect(list.mainEntity?.numberOfItems).toBe(2);
    expect(list.mainEntity?.itemListElement[1].position).toBe(2);
  });

  it("gives free courses a zero-price offer and leaves paid ones without an invented price", () => {
    const base = { locale: "en-pk" as const, path: "/courses/a/b", name: "n", description: "d", academyName: "A" };
    expect(courseLd({ ...base, free: true }).offers).toMatchObject({ price: 0, priceCurrency: "PKR" });
    expect("offers" in courseLd({ ...base, free: false })).toBe(false);
    expect(courseLd(base).provider).toEqual({ "@type": "EducationalOrganization", name: "A" });
  });

  it("builds a FAQPage from translated question and answer pairs", () => {
    const f = faqLd("en-pk", [{ q: "Q1?", a: "A1" }]);
    expect(f["@type"]).toBe("FAQPage");
    expect(f.mainEntity[0]).toMatchObject({ "@type": "Question", name: "Q1?", acceptedAnswer: { text: "A1" } });
  });
});

describe("robots for AI crawlers", () => {
  const r = robots();
  const rules = Array.isArray(r.rules) ? r.rules : [r.rules];

  it("lets the named AI crawlers read public pages but keeps them out of the same private areas", () => {
    const ai = rules.find((x) => Array.isArray(x.userAgent) && x.userAgent.includes("GPTBot"));
    expect(ai).toBeDefined();
    expect(ai!.allow).toBe("/");
    expect(ai!.disallow).toEqual(DISALLOWED_PATHS);
    for (const bot of ["ClaudeBot", "PerplexityBot", "Google-Extended", "OAI-SearchBot"]) expect(AI_CRAWLERS).toContain(bot);
  });

  it("never disallows the whole site", () => {
    for (const rule of rules) expect([rule.disallow ?? []].flat()).not.toContain("/");
  });
});

describe("llms.txt", () => {
  const short = buildLlmsTxt();
  const full = buildLlmsFullTxt();

  it("follows the llms.txt layout: an H1, a blockquote summary, then sections of links", () => {
    expect(short.startsWith("# Ilm Academy")).toBe(true);
    expect(short).toMatch(/\n> .+/);
    expect(short).toMatch(/\n## .+\n/);
    expect(short).toMatch(/- \[[^\]]+\]\(https?:\/\/[^)]+\)/);
  });

  it("presents the site as Islamic courses in general, not the Darse Nizami alone, and says what a certificate is not", () => {
    for (const text of [short, full]) {
      for (const topic of [/Qur'an/, /Tajweed/, /Hifz/, /Arabic/, /hadith/i, /fiqh/i, /tafsir/i, /Darse Nizami/]) expect(text).toMatch(topic);
      expect(text).toMatch(/not a board qualification/i);
      expect(text).not.toMatch(/not a publisher|distribution permission|permission on record/i);
    }
  });

  it("links only to English pages while the other languages are unindexed", () => {
    const urls = [...short.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map((m) => m[1]);
    expect(urls.length).toBeGreaterThan(5);
    for (const u of urls) expect(u).not.toMatch(/\/(ur-pk|ar)(\/|$)/);
  });

  it("carries the long-form answers in the full version", () => {
    expect(full.length).toBeGreaterThan(short.length * 3);
    expect(full).toMatch(/Frequently asked questions|FAQ/i);
    expect(full).toMatch(/Glossary/i);
  });
});
