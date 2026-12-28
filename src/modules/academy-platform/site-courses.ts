import { COURSES, whoText, type Course } from "@/content/academy/courses";
import { LESSON_MINUTES, LONGER_LESSON_MINUTES } from "@/content/academy/fees";
import { href, type Locale } from "@/lib/i18n/config";
import { isAcademyMode } from "@/lib/site-mode";

/**
 * The website and the dashboard of the owner's own academy offer the same courses. The website's course pages are written content
 * (src/content/academy/courses.ts); the dashboard needs real course rows so lessons, students and teachers can hang off them. This file
 * turns the first into the second and is the only place that knows how: the import button, the links between the two and the tests all
 * read it. A website course and its dashboard course are the same course when their web addresses (slugs) match.
 */

export type SiteCourseImport = {
  slug: string;
  title: string;
  /** Up to 300 characters, the limit of the summary column. */
  summary: string;
  /** Plain text, up to 5,000 characters, the limit of the description column. */
  description: string;
  /** One module whose lessons are the things the website says students work on. */
  outline: { title: string; lessons: string[] }[];
};

const SUMMARY_MAX = 300;
const LESSON_MAX = 160;

/** Cut at a word boundary so a long line never ends mid-word. Text that already fits is returned as it is. */
function fit(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 0 ? cut.lastIndexOf(" ") : cut.length).replace(/[,;:.\s]+$/, "")}.`;
}

function describe(c: Course): string {
  return [
    c.answer,
    [c.who.length > 0 && `For: ${whoText(c.who)}`, `Lesson length: ${LESSON_MINUTES} minutes, up to ${LONGER_LESSON_MINUTES} where the course needs it or on request`, `Level: ${c.level}`].filter(Boolean).join("\n"),
    `How a lesson goes\n${c.lesson}`,
    `How long it takes\n${c.time}`,
  ].join("\n\n");
}

export function toImport(c: Course): SiteCourseImport {
  return {
    slug: c.slug,
    title: c.name,
    summary: fit(c.description, SUMMARY_MAX),
    description: describe(c),
    outline: [{ title: "What the course covers", lessons: c.work.map((w) => fit(w, LESSON_MAX)) }],
  };
}

/** Every course the website offers, ready to become a draft course in the dashboard. */
export const siteCourseImports = (): SiteCourseImport[] => COURSES.map(toImport);

const SLUGS = new Set(COURSES.map((c) => c.slug));

/** True when the website has a written course page at /courses/{slug}. */
export const isSiteCourse = (slug: string): boolean => SLUGS.has(slug);

/** True when the owner's academy shows this course on the website: a written page, or a dashboard course that has been published. */
export const showsOnWebsite = (slug: string, published: boolean): boolean => isSiteCourse(slug) || published;

/**
 * Where the public page for a dashboard course lives, or null when it has none.
 * - On the academy website, only the owner's own academy has public pages, and only for the courses the website describes. Those open
 *   at /courses/{slug} whether or not the dashboard course is published, because the website page does not depend on it.
 * - On the full platform, a published course has a page under its academy.
 */
export function courseViewHref(locale: Locale, academySlug: string, courseSlug: string, o: { house: boolean; published: boolean }): string | null {
  if (isAcademyMode()) return o.house && showsOnWebsite(courseSlug, o.published) ? href(locale, `/courses/${courseSlug}`) : null;
  return o.published ? href(locale, `/courses/${academySlug}/${courseSlug}`) : null;
}

/**
 * Where an academy's public page is, or null when there is none. On the academy website the owner's own academy IS the website, so it
 * opens the home page; a partner academy has no public page there (its storefront is switched off), so no link is shown. On the full
 * platform every academy has its storefront at /a/{slug}.
 */
export function academyPageHref(locale: Locale, slug: string, house: boolean): string | null {
  if (!isAcademyMode()) return href(locale, `/a/${slug}`);
  return house ? href(locale, "/") : null;
}

/**
 * The addresses the owner hands to students on the academy website: the home page for "our academy" and the enroll page for "join".
 * The marketplace addresses (/a/{slug}, /apply/{slug}) are switched off there and would be dead links. Returns null on the full
 * platform and for every academy but the owner's own, which keep the marketplace addresses.
 */
export function houseSharePaths(locale: Locale, house: boolean): { page: string; apply: string } | null {
  if (!isAcademyMode() || !house) return null;
  return { page: href(locale, "/"), apply: href(locale, "/enroll") };
}
