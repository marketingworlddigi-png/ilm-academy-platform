import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Some site constants are fixed when a module loads (see lib/schema.ts), so the mode is set before any import runs.
vi.hoisted(() => { process.env.NEXT_PUBLIC_SITE_MODE = "academy"; });
import { AUDIENCES } from "@/content/academy/audiences";
import { COURSES } from "@/content/academy/courses";
import { ALL_FAQ } from "@/content/academy/faq";
import { CURRENCIES, DAYS, GROUP_MAX, guessCurrency, price } from "@/content/academy/fees";
import { GUIDES } from "@/content/academy/guides";
import { PLACES } from "@/content/academy/places";
import { POLICIES } from "@/content/academy/policies";
import { ZONE_VALUES, zoneFromBrowser } from "@/content/academy/trial";
import { academyArticleLd, academyCourseLd, academyCourseListLd, academyFaqLd, academyPageLd } from "@/lib/academy-schema";
import { buildAcademyLlmsFullTxt, buildAcademyLlmsTxt } from "@/lib/llms-academy";
import { organizationLd, websiteLd } from "@/lib/schema";
import { alternatesFor } from "@/lib/seo";
import { academyMeta } from "@/components/academy-site/meta";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SITE_MODE", "academy");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://academy.example");
});
afterEach(() => vi.unstubAllEnvs());

describe("page titles and descriptions", () => {
  const pages = [
    ...COURSES.map((c) => ({ id: `course ${c.slug}`, title: c.seoTitle, description: c.description })),
    ...AUDIENCES.map((a) => ({ id: `audience ${a.slug}`, title: a.seoTitle, description: a.description })),
    ...PLACES.map((p) => ({ id: `place ${p.slug}`, title: p.seoTitle, description: p.description })),
    ...GUIDES.map((g) => ({ id: `guide ${g.slug}`, title: g.seoTitle, description: g.description })),
    ...POLICIES.map((p) => ({ id: `policy ${p.slug}`, title: p.seoTitle, description: p.description })),
  ];

  it("keeps every title short enough to show whole in a search result", () => {
    const bad = pages.filter((p) => p.title.length <= 15 || p.title.length > 70).map((p) => `${p.id} (${p.title.length}): ${p.title}`);
    expect(bad).toEqual([]);
  });

  it("keeps every description a useful length", () => {
    const bad = pages.filter((p) => p.description.length < 70 || p.description.length > 175).map((p) => `${p.id} (${p.description.length})`);
    expect(bad).toEqual([]);
  });

  it("never repeats a title or a description across pages", () => {
    expect(new Set(pages.map((p) => p.title)).size).toBe(pages.length);
    expect(new Set(pages.map((p) => p.description)).size).toBe(pages.length);
  });

  it("builds the page metadata with one canonical address and no language alternates", () => {
    const m = academyMeta({ path: "/fees", title: "Fees", description: "What it costs" });
    expect(m.alternates?.canonical).toBe("https://academy.example/fees");
    expect(alternatesFor("en-pk", "/fees").languages).toEqual({});
    expect(alternatesFor("ur-pk", "/fees").canonical).toBe("https://academy.example/fees");
  });
});

describe("structured data", () => {
  it("describes an academy with no Pakistan, no search box, no rating and no review", () => {
    const text = JSON.stringify([organizationLd(), websiteLd("en-pk")]);
    expect(text).not.toMatch(/pakistan|pkr|darse|madrasa|SearchAction|potentialAction/i);
    for (const key of ["aggregateRating", "review", "address", "sameAs", "employee", "founder"]) expect(text).not.toContain(`"${key}"`);
    expect(text).toContain("EducationalOrganization");
  });

  it("gives the phone only inside the contact point, in international form", () => {
    vi.stubEnv("NEXT_PUBLIC_WHATSAPP", "+44 7700 900123");
    const org = organizationLd() as { telephone?: string; contactPoint?: { telephone?: string; url?: string } };
    expect(org.telephone).toBeUndefined();
    expect(org.contactPoint?.telephone).toBe("+447700900123");
    expect(org.contactPoint?.url).toBe("https://wa.me/447700900123");
  });

  it("gives every course page a Course with one offer per currency, a real price and no rating", () => {
    for (const c of COURSES) {
      const ld = academyCourseLd(c);
      expect(ld["@type"]).toBe("Course");
      expect(ld.url).toBe(`https://academy.example/courses/${c.slug}`);
      expect(ld.offers.map((o) => o.priceCurrency)).toEqual(CURRENCIES);
      for (const o of ld.offers) expect(o.price).toBeGreaterThan(0);
      expect(JSON.stringify(ld)).not.toMatch(/aggregateRating|"review"|pakistan|pkr/i);
    }
    expect(COURSES.length).toBeGreaterThanOrEqual(3);
  });

  it("lists every course in the hub's ItemList", () => {
    const ld = academyCourseListLd(COURSES);
    expect(ld.numberOfItems).toBe(COURSES.length);
    expect(ld.itemListElement[0]!.url).toBe(`https://academy.example/courses/${COURSES[0]!.slug}`);
  });

  it("builds a FAQ, a page and an article that point back at the academy", () => {
    const faq = academyFaqLd(ALL_FAQ.slice(0, 3));
    expect(faq["@type"]).toBe("FAQPage");
    expect(faq.mainEntity).toHaveLength(3);
    const page = academyPageLd({ path: "/fees", name: "Fees", description: "d" });
    expect(page.url).toBe("https://academy.example/fees");
    const g = GUIDES[0]!;
    const article = academyArticleLd({ path: `/guides/${g.slug}`, headline: g.title, description: g.description });
    expect(article["@type"]).toBe("Article");
    expect(article.url).toBe(`https://academy.example/guides/${g.slug}`);
    // The academy is the author: no person is named because no teacher is known yet.
    expect(article.author).toEqual({ "@id": "https://academy.example/#organization" });
    expect(JSON.stringify(article)).not.toContain("Person");
  });
});

describe("fees", () => {
  it("gives a lower price to a group than to one-to-one, and rises with the days and with the advanced band", () => {
    for (const cur of CURRENCIES) {
      for (const band of ["core", "advanced"] as const) {
        let last = 0;
        for (const d of DAYS) {
          const one = price("one", band, d, cur);
          expect(price("group", band, d, cur), `${cur} ${band} ${d}`).toBeLessThan(one);
          expect(one).toBeGreaterThan(last);
          last = one;
        }
      }
      for (const d of DAYS) expect(price("one", "advanced", d, cur)).toBeGreaterThan(price("one", "core", d, cur));
    }
    expect(GROUP_MAX).toBe(4);
  });

  it("picks a currency from the visitor's time zone, defaulting to dollars", () => {
    expect(guessCurrency("Europe/London")).toBe("GBP");
    expect(guessCurrency("America/Toronto")).toBe("CAD");
    expect(guessCurrency("America/New_York")).toBe("USD");
    expect(guessCurrency(undefined)).toBe("USD");
  });

  it("shows Australian visitors Australian dollars and European visitors euros", () => {
    for (const z of ["Australia/Sydney", "Australia/Perth", "Australia/Adelaide"]) expect(guessCurrency(z), z).toBe("AUD");
    for (const z of ["Europe/Dublin", "Europe/Paris", "Europe/Berlin", "Europe/Sofia", "Europe/Stockholm", "Europe/Warsaw"]) expect(guessCurrency(z), z).toBe("EUR");
    expect(guessCurrency("Asia/Karachi")).toBe("USD");
  });

  it("lists every Australian and European time zone the booking form offers, so a visitor's own zone is selected", () => {
    for (const z of ["Australia/Sydney", "Australia/Brisbane", "Australia/Adelaide", "Australia/Darwin", "Australia/Perth", "Europe/Dublin", "Europe/Berlin", "Europe/Athens"]) {
      expect(zoneFromBrowser(z), z).toBe(z);
    }
  });

  it("has a fixed price for every currency in every plan", () => {
    for (const cur of CURRENCIES) {
      for (const d of DAYS) {
        for (const [format, band] of [["one", "core"], ["one", "advanced"], ["group", "core"], ["group", "advanced"]] as const) {
          expect(price(format, band, d, cur), `${cur} ${format} ${band} ${d}`).toBeGreaterThan(0);
        }
      }
    }
    expect(CURRENCIES).toEqual(["USD", "GBP", "CAD", "EUR", "AUD"]);
  });

  it("falls back to a listed time zone when the browser's is not one we offer", () => {
    expect(ZONE_VALUES).toContain(zoneFromBrowser("Europe/London"));
    expect(ZONE_VALUES).toContain(zoneFromBrowser("Pacific/Fiji"));
    expect(ZONE_VALUES).toContain(zoneFromBrowser(undefined));
  });
});

describe("llms.txt", () => {
  it("describes the academy, links the public pages and names nothing from the platform", () => {
    const short = buildAcademyLlmsTxt();
    const full = buildAcademyLlmsFullTxt();
    for (const t of [short, full]) {
      expect(t).toContain("https://academy.example/courses");
      expect(t).toContain("https://academy.example/fees");
      expect(t).not.toMatch(/pakistan|pkr|darse|madrasa|\/library|\/books|\/pricing/i);
    }
    expect(full.length).toBeGreaterThan(short.length);
    for (const c of COURSES) expect(full).toContain(`/courses/${c.slug}`);
  });
});
