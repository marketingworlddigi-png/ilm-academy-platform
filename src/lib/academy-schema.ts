// Structured data for the single-academy site. Pure functions, so they can be tested without a server.
// Rules this file keeps: no teacher is named (there is none to name yet), no rating or review is emitted, and every price comes from
// content/academy/fees.ts, the same file the fees page reads, so the page and the markup cannot drift apart.
import { absoluteUrl } from "@/lib/site";
import { BRAND_NAME, OG_IMAGE, UPDATED } from "@/content/academy/brand";
import type { Course } from "@/content/academy/courses";
import { CURRENCIES, LESSON_MINUTES, price, type Band } from "@/content/academy/fees";

const ORG = () => ({ "@id": absoluteUrl("/#organization") });

/** A course page's Course entity. Google wants three or more Course pages, which the academy has; each carries one offer per currency. */
export function academyCourseLd(c: Course) {
  const url = absoluteUrl(`/courses/${c.slug}`);
  const band: Band = c.advanced ? "advanced" : "core";
  return {
    "@context": "https://schema.org",
    "@type": "Course",
    "@id": `${url}#course`,
    name: c.title,
    description: c.description,
    url,
    inLanguage: "en",
    ...(c.level ? { educationalLevel: c.level } : {}),
    provider: { "@type": "EducationalOrganization", name: BRAND_NAME, url: absoluteUrl("/"), ...ORG() },
    offers: CURRENCIES.map((cur) => ({
      "@type": "Offer",
      category: "Paid",
      price: price("one", band, 2, cur),
      priceCurrency: cur,
      description: `One-to-one, two ${LESSON_MINUTES}-minute lessons a week, per month, per student. Small groups cost less.`,
      url: absoluteUrl("/fees"),
    })),
    hasCourseInstance: {
      "@type": "CourseInstance",
      courseMode: "Online",
      courseWorkload: `PT${LESSON_MINUTES}M`,
      inLanguage: "en",
    },
  };
}

/** The courses hub: a list of every course page. */
export function academyCourseListLd(courses: Course[]) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${BRAND_NAME} courses`,
    numberOfItems: courses.length,
    itemListElement: courses.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.title, url: absoluteUrl(`/courses/${c.slug}`) })),
  };
}

type Kind = "WebPage" | "AboutPage" | "CollectionPage" | "ContactPage";

/** A page-level entity for the academy, with the headline and the quick answer marked as the parts to read aloud. */
export function academyPageLd(o: { path: string; name: string; description: string; type?: Kind }) {
  const url = absoluteUrl(o.path);
  return {
    "@context": "https://schema.org",
    "@type": o.type ?? "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: o.name,
    description: o.description,
    inLanguage: "en",
    isPartOf: { "@id": absoluteUrl("/#website") },
    publisher: ORG(),
    dateModified: UPDATED,
    speakable: { "@type": "SpeakableSpecification", cssSelector: ["h1", ".quick-answer"] },
  };
}

/** A guide as an Article. The author is the academy, not a person: no named writer exists yet. */
export function academyArticleLd(o: { path: string; headline: string; description: string }) {
  const url = absoluteUrl(o.path);
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${url}#article`,
    mainEntityOfPage: url,
    url,
    headline: o.headline,
    description: o.description,
    inLanguage: "en",
    image: absoluteUrl(OG_IMAGE),
    author: ORG(),
    publisher: ORG(),
    datePublished: UPDATED,
    dateModified: UPDATED,
    speakable: { "@type": "SpeakableSpecification", cssSelector: ["h1", ".quick-answer"] },
  };
}

/** FAQPage for a list of questions, written for the English academy site. */
export function academyFaqLd(items: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: "en",
    mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}
