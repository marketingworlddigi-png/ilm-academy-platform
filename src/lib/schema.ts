// Structured data (schema.org JSON-LD) builders. Pure functions so they can be unit-tested and reused by every page.
// Only facts the site actually holds are emitted: no ratings, addresses, phone numbers or social profiles are invented.
import { defaultLocale, href, htmlLangOf, type Locale } from "@/lib/i18n/config";
import { absoluteUrl } from "@/lib/site";
import { isAcademyMode } from "@/lib/site-mode";
import { BRAND_NAME, OG_IMAGE, UPDATED, contact } from "@/content/academy/brand";

// Two sites share these builders: the single online academy (the default, see site-mode.ts) and the full platform it was built from.
// The constants below are fixed when the server starts, which is when the mode is fixed too.
const ACADEMY = isAcademyMode();
/** The picture used as the site image in structured data: the academy has its own, the platform keeps the original. */
const SHARE_IMAGE = ACADEMY ? OG_IMAGE : "/og-default.png";

/** Date the long-form editorial content was last changed. Update when guides or subject pages change materially. */
export const CONTENT_UPDATED = ACADEMY ? UPDATED : "2026-11-09";

export const SITE_NAME = ACADEMY ? BRAND_NAME : "Ilm Academy";
export const SITE_TAGLINE = ACADEMY
  ? "Live Quran and Islamic studies classes online, for families in the USA, UK, Canada, Australia and Europe"
  : "Islamic courses online: Qur'an, Tajweed, Arabic, hadith, fiqh and the Darse Nizami";
export const SITE_DESCRIPTION = ACADEMY
  ? `${BRAND_NAME} teaches the Quran and Islamic studies online, live, one-to-one or in groups of up to four. Male and female teachers, 30-minute lessons at times that suit your time zone, and a free trial class for children and adults in the USA, UK, Canada, Australia and Europe.`
  : "Ilm Academy is an online home for Islamic learning: courses in Qur'an recitation and Tajweed, Hifz, Arabic, hadith, fiqh, tafsir and aqidah, the full eight-year Darse Nizami, a library of books and notes, and study guides in English, Urdu and Arabic.";

const ORG_ID = () => absoluteUrl("/#organization");
const SITE_ID = () => absoluteUrl("/#website");

/** The organisation behind the site. Referenced by @id from every other entity so crawlers see one consistent publisher. */
export function organizationLd() {
  if (isAcademyMode()) return academyOrganizationLd();
  return {
    "@context": "https://schema.org",
    "@type": ["Organization", "EducationalOrganization"],
    "@id": ORG_ID(),
    name: SITE_NAME,
    alternateName: ["علم اکیڈمی", "أكاديمية علم", "Ilm Academy Platform"],
    url: absoluteUrl(href(defaultLocale, "")),
    logo: { "@type": "ImageObject", url: absoluteUrl("/logo.png"), width: 512, height: 512 },
    image: absoluteUrl(SHARE_IMAGE),
    description: SITE_DESCRIPTION,
    areaServed: { "@type": "Country", name: "Pakistan" },
    knowsAbout: ["Islamic education", "Qur'an recitation", "Tajweed", "Hifz", "Arabic language", "Darse Nizami", "Aalim course", "Fiqh", "Hadith", "Tafsir", "Aqidah", "Madrasa curriculum"],
    knowsLanguage: ["en", "ur", "ar"],
  };
}

/** The website entity, with a sitelinks search box pointing at the site's own search page. */
export function websiteLd(locale: Locale) {
  // The academy site has no search page (the library is switched off), so it promises no search box.
  if (isAcademyMode()) {
    return {
      "@context": "https://schema.org", "@type": "WebSite", "@id": SITE_ID(), name: BRAND_NAME, url: absoluteUrl("/"),
      inLanguage: "en", publisher: { "@id": ORG_ID() },
    };
  }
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

/** The academy as an organisation. Only things that are true and known today: no street address, rating or founder is invented. The phone is the WhatsApp number on the contact page. */
function academyOrganizationLd() {
  const c = contact();
  return {
    "@context": "https://schema.org",
    "@type": ["Organization", "EducationalOrganization"],
    "@id": ORG_ID(),
    name: BRAND_NAME,
    url: absoluteUrl("/"),
    logo: { "@type": "ImageObject", url: absoluteUrl("/logo.png"), width: 512, height: 512 },
    image: absoluteUrl(SHARE_IMAGE),
    description: SITE_DESCRIPTION,
    areaServed: [
      { "@type": "Country", name: "United States" },
      { "@type": "Country", name: "United Kingdom" },
      { "@type": "Country", name: "Canada" },
    ],
    knowsAbout: ["Quran recitation", "Tajweed", "Quran memorization", "Noorani Qaida", "Arabic language", "Islamic studies", "Hadith", "Seerah", "Islamic education for children"],
    knowsLanguage: "en",
    ...(c.email ? { email: c.email } : {}),
    ...(c.email || c.whatsapp
      ? { contactPoint: { "@type": "ContactPoint", contactType: "enrolment", availableLanguage: "English", ...(c.email ? { email: c.email } : {}), ...(c.whatsapp ? { telephone: c.whatsapp.e164, url: c.whatsapp.href } : {}) } }
      : {}),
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
    image: absoluteUrl(SHARE_IMAGE),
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
