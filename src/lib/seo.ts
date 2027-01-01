import { defaultLocale, href, htmlLangOf, type Locale } from "@/lib/i18n/config";
import { absoluteUrl } from "@/lib/site";
import { SUBJECTS } from "@/content/subjects";
import { GUIDES } from "@/content/guides";
import { PROGRAMS } from "@/content/programs";
import { indexingAllowed, isAcademyMode, platformIndexingAllowed } from "@/lib/site-mode";
import { PLATFORM_ONLY_SEGMENTS } from "@/lib/site-routes";
import { UPDATED } from "@/content/academy/brand";
import { COURSES } from "@/content/academy/courses";
import { AUDIENCES } from "@/content/academy/audiences";
import { PLACES } from "@/content/academy/places";
import { GUIDES as ACADEMY_GUIDES } from "@/content/academy/guides";
import { POLICIES } from "@/content/academy/policies";

const STATIC_PAGES = ["/about", "/darse-nizami", "/how-it-works", "/for-academies", "/programs", "/subjects", "/guides", "/faq", "/glossary", "/copyright", "/photo-credits"];

/**
 * Languages whose pages have real, human-reviewed translations. Until Urdu and Arabic copy lands, those routes
 * still serve English text, so they are kept out of the sitemap and marked noindex (links are still followed).
 * Add a locale here when its translation ships; sitemap, robots meta and hreflang all follow automatically.
 */
export const TRANSLATED_LOCALES: readonly Locale[] = ["en-pk"];
export const isTranslated = (l: Locale) => TRANSLATED_LOCALES.includes(l);

/** Robots meta for a language's pages: untranslated languages are noindex,follow. */
export const robotsForLocale = (l: Locale) => (isTranslated(l) ? { index: true, follow: true } : { index: false, follow: true });

/** Canonical (absolute, self-referencing) plus hreflang alternates for every translated language and x-default. */
export function alternatesFor(locale: Locale, path: string) {
  // The academy site is English only: the other languages redirect, so there is one canonical address and no hreflang.
  if (isAcademyMode()) return { canonical: absoluteUrl(href(defaultLocale, path)), languages: {} as Record<string, string> };
  const languages: Record<string, string> = {};
  for (const l of TRANSLATED_LOCALES) languages[htmlLangOf(l)] = absoluteUrl(href(l, path));
  languages["x-default"] = absoluteUrl(href(defaultLocale, path));
  return { canonical: absoluteUrl(href(locale, path)), languages };
}

/** Canonical and hreflang for an academy page that lives on the academy's own address, where its page is the home page of each language. */
export function alternatesOnHost(locale: Locale, host: string) {
  const languages: Record<string, string> = {};
  for (const l of TRANSLATED_LOCALES) languages[htmlLangOf(l)] = `https://${host}/${l}`;
  languages["x-default"] = `https://${host}/${defaultLocale}`;
  return { canonical: `https://${host}/${locale}`, languages };
}

/** Private or per-user areas: kept out of search results (robots.txt here, X-Robots-Tag in the middleware). */
export const DISALLOWED_PATHS = [
  ...["account", "admin", "login", "signup", "forgot-password", "reset-password", "checkout", "academy", "my-classes", "join"].map((p) => `/*/${p}`),
  "/*/books/*/read",
  "/*/certificates/",
  "/*/courses/*/*/lessons/",
  "/auth/",
  "/api/",
];

/**
 * What robots.txt keeps crawlers out of. The academy site's English pages have no language prefix, so the same private areas are
 * listed without it as well. The platform sections that are switched off are not listed: they answer "not found" and carry noindex,
 * and a Disallow line would stop search engines from ever seeing that.
 */
export function disallowedPaths(): string[] {
  if (!isAcademyMode()) return DISALLOWED_PATHS;
  const own = ["account", "admin", "login", "signup", "forgot-password", "reset-password", "academy", "learn", "my-classes", "join", "parent", "invite"].map((p) => `/${p}`);
  // A hidden platform page answers 404 and says noindex itself, so it is not listed here: the other private paths stay.
  const hidden = (p: string) => PLATFORM_ONLY_SEGMENTS.some((s) => new RegExp(`^(?:/\\*)?/${s}(?:/|$)`).test(p));
  return [...own, ...DISALLOWED_PATHS.filter((p) => !hidden(p))];
}

/**
 * Search and answer-engine crawlers named explicitly so the intent is on record: the public pages may be read, cited and
 * summarised by generative search (GEO). They follow the same DISALLOWED_PATHS as everyone else, so reader pages for books
 * and anything private stay closed. Remove a name here to opt that crawler out.
 */
export const AI_CRAWLERS = [
  "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-User", "Claude-SearchBot", "PerplexityBot", "Perplexity-User",
  "Google-Extended", "Applebot-Extended", "Bingbot", "Amazonbot", "DuckAssistBot", "meta-externalagent", "MistralAI-User", "cohere-ai",
] as const;

export type SitemapSource = {
  boards: { slug: string; updated_at: string }[];
  levels: { slug: string; board_slug: string }[];
  subjectLinks: { board_slug: string; level_slug: string; subject_slug: string }[];
  books: { id: string; updated_at: string }[];
  courses?: { academy_slug: string; slug: string; updated_at: string }[];
};

export type SitemapEntry = { path: string; lastModified?: string };

/** Every public path, once per translated language. Pure so it can be tested without a database. */
export function buildSitemapPaths(src: SitemapSource): SitemapEntry[] {
  const base: SitemapEntry[] = [{ path: "/" }, { path: "/library" }, { path: "/courses" }, { path: "/pricing" }];
  for (const p of STATIC_PAGES) base.push({ path: p });
  for (const s of SUBJECTS) base.push({ path: `/subjects/${s.slug}` });
  for (const p of PROGRAMS) base.push({ path: `/programs/${p.slug}` });
  for (const g of GUIDES) base.push({ path: `/guides/${g.slug}` });
  for (const b of src.boards) base.push({ path: `/library/${b.slug}`, lastModified: b.updated_at });
  for (const l of src.levels) base.push({ path: `/library/${l.board_slug}/${l.slug}` });
  for (const s of src.subjectLinks) base.push({ path: `/library/${s.board_slug}/${s.level_slug}/${s.subject_slug}` });
  for (const bk of src.books) base.push({ path: `/books/${bk.id}`, lastModified: bk.updated_at });
  for (const c of src.courses ?? []) base.push({ path: `/courses/${c.academy_slug}/${c.slug}`, lastModified: c.updated_at });
  return TRANSLATED_LOCALES.flatMap((l) => base.map((e) => ({ path: href(l, e.path), lastModified: e.lastModified })));
}

/** Every public page of the academy site, once. The platform sections are not here: they are switched off. */
export function buildAcademySitemap(courses: { slug: string }[] = COURSES, options: { referral?: boolean } = {}): SitemapEntry[] {
  const paths = [
    "/", "/courses", ...courses.map((c) => `/courses/${c.slug}`),
    ...AUDIENCES.map((a) => `/for/${a.slug}`),
    "/online-quran-classes", ...PLACES.map((p) => `/online-quran-classes/${p.slug}`),
    "/fees", "/free-trial", "/enroll", "/teachers", "/how-it-works", "/about", "/faq", "/contact",
    "/guides", ...ACADEMY_GUIDES.map((g) => `/guides/${g.slug}`),
    ...POLICIES.map((p) => `/${p.slug}`),
    // The Refer a family page exists only while the owner has the program on; off, it answers "not found" and must not be listed.
    ...(options.referral ? ["/refer-a-family"] : []),
  ];
  return paths.map((path) => ({ path, lastModified: UPDATED }));
}

/** What the sitemap lists: nothing until the owner launches (the academy) or allows platform indexing on purpose. */
export const sitemapMode = (): "academy" | "platform" | "none" =>
  isAcademyMode() ? (indexingAllowed() ? "academy" : "none") : platformIndexingAllowed() ? "platform" : "none";
