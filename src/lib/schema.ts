// Structured data (schema.org JSON-LD) builders. Pure functions so they can be unit-tested and reused by every page.
// Only facts the site actually holds are emitted: no ratings, addresses, phone numbers or social profiles are invented.
import { defaultLocale, href, htmlLangOf, type Locale } from "@/lib/i18n/config";
import { absoluteUrl } from "@/lib/site";

/** Date the long-form editorial content was last reviewed. Update when guides or subject pages change materially. */
export const CONTENT_UPDATED = "2026-11-09";

export const SITE_NAME = "Ilm Academy";
export const SITE_TAGLINE = "Darse Nizami online: books, courses and study guides for the madrasa syllabus";
export const SITE_DESCRIPTION =
  "Ilm Academy is an online home for the Darse Nizami, the classical eight-year madrasa course. It offers a library of books and notes whose distribution permission is recorded, lesson-by-lesson courses from approved academies, and long-form study guides.";

const ORG_ID = () => absoluteUrl("/#organization");
const SITE_ID = () => absoluteUrl("/#website");

/** The organisation behind the site. Referenced by @id from every other entity so crawlers see one consistent publisher. */
export function organizationLd() {
  return {
    "@context": "https://schema.org",
    "@type": ["Organization", "EducationalOrganization"],
    "@id": ORG_ID(),
    name: SITE_NAME,
    alternateName: ["علم اکیڈمی", "أكاديمية علم", "Ilm Academy Platform"],
    url: absoluteUrl(href(defaultLocale, "")),
    logo: { "@type": "ImageObject", url: absoluteUrl("/logo.png"), width: 512, height: 512 },
    image: absoluteUrl("/og-default.png"),
    description: SITE_DESCRIPTION,
    areaServed: { "@type": "Country", name: "Pakistan" },
    knowsAbout: ["Darse Nizami", "Islamic education", "Arabic grammar", "Fiqh", "Hadith", "Tafsir", "Madrasa curriculum"],
    knowsLanguage: ["en", "ur", "ar"],
  };
}

/** The website entity, with a sitelinks search box pointing at the site's own search page. */
export function websiteLd(locale: Locale) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": SITE_ID(),
    name: SITE_NAME,
    url: absoluteUrl(href(defaultLocale, "")),
    inLanguage: htmlLangOf(locale),
    publisher: { "@id": ORG_ID() },
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${absoluteUrl(href(locale, "/search"))}?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  };
}

type PageKind = "WebPage" | "AboutPage" | "CollectionPage" | "FAQPage" | "ContactPage";

/**
 * A page-level entity. `speakable` marks the headline and the quick-answer block as the parts a voice assistant
 * or answer engine should read aloud or quote.
 */
export function webPageLd(o: { locale: Locale; path: string; name: string; description: string; type?: PageKind; items?: { name: string; path: string }[] }) {
  return {
    "@context": "https://schema.org",
    "@type": o.type ?? "WebPage",
    "@id": `${absoluteUrl(href(o.locale, o.path))}#webpage`,
    url: absoluteUrl(href(o.locale, o.path)),
    name: o.name,
    description: o.description,
    inLanguage: htmlLangOf(o.locale),
    isPartOf: { "@id": SITE_ID() },
    publisher: { "@id": ORG_ID() },
    dateModified: CONTENT_UPDATED,
    speakable: { "@type": "SpeakableSpecification", cssSelector: ["h1", ".quick-answer"] },
    ...(o.items?.length
      ? { mainEntity: { "@type": "ItemList", numberOfItems: o.items.length, itemListElement: o.items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, url: absoluteUrl(href(o.locale, it.path)) })) } }
      : {}),
  };
}

/** An article (guide or subject explainer) with the publisher, dates and speakable parts search and answer engines look for. */
export function articleLd(o: { locale: Locale; path: string; headline: string; description?: string; about?: string; keywords?: string[]; section?: string }) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${absoluteUrl(href(o.locale, o.path))}#article`,
    mainEntityOfPage: absoluteUrl(href(o.locale, o.path)),
    url: absoluteUrl(href(o.locale, o.path)),
    headline: o.headline,
    ...(o.description ? { description: o.description } : {}),
    inLanguage: htmlLangOf(o.locale),
    image: absoluteUrl("/og-default.png"),
    author: { "@id": ORG_ID() },
    publisher: { "@id": ORG_ID() },
    datePublished: CONTENT_UPDATED,
    dateModified: CONTENT_UPDATED,
    ...(o.about ? { about: { "@type": "Thing", name: o.about } } : {}),
    ...(o.keywords?.length ? { keywords: o.keywords.join(", ") } : {}),
    ...(o.section ? { articleSection: o.section } : {}),
    speakable: { "@type": "SpeakableSpecification", cssSelector: ["h1", ".quick-answer"] },
  };
}

/** A course offered by an academy. Free courses carry a zero-price offer; paid ones are left without an invented price. */
export function courseLd(o: { locale: Locale; path: string; name: string; description: string; academyName: string; academyPath?: string; free?: boolean }) {
  return {
    "@context": "https://schema.org",
    "@type": "Course",
    "@id": `${absoluteUrl(href(o.locale, o.path))}#course`,
    name: o.name,
    description: o.description,
    url: absoluteUrl(href(o.locale, o.path)),
    inLanguage: htmlLangOf(o.locale),
    provider: { "@type": "EducationalOrganization", name: o.academyName, ...(o.academyPath ? { url: absoluteUrl(href(o.locale, o.academyPath)) } : {}) },
    isPartOf: { "@id": SITE_ID() },
    ...(o.free ? { offers: { "@type": "Offer", price: 0, priceCurrency: "PKR", category: "Free" } } : {}),
  };
}

/** FAQPage from question/answer pairs already translated for the reader. */
export function faqLd(locale: Locale, items: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: htmlLangOf(locale),
    mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}
