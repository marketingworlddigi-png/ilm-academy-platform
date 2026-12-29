import { z } from "zod";
import { CHILDREN_PHOTOS, PHOTOS, type PhotoKey } from "@/content/banners";
import { AUDIENCE_ORDER, COURSES, GROUP_ORDER, type Audience, type Course, type GroupId } from "@/content/academy/courses";
import { GROUP_PHOTO } from "@/content/academy/posters";

/**
 * A course added in the dashboard can also have a page on the website. The dashboard row carries the title, summary, description and
 * lessons; this file holds the rest of what the website page needs (its group, the photograph, the facts strip, the questions) and turns
 * both into the same shape the written courses use, so a new course looks exactly like the others.
 *
 * Pure on purpose: no database, no server-only code, so the same rules run in the dashboard form, the public page and the tests.
 * Anything the owner leaves blank stays blank and the page leaves that part out. Nothing is invented to fill a gap.
 */

/** The photographs a course may wear. The children's photographs are kept for the home page and the enrol pages. */
export const SITE_PHOTO_KEYS = (Object.keys(PHOTOS) as PhotoKey[]).filter((k) => !CHILDREN_PHOTOS.includes(k) && !("own" in PHOTOS[k]));

const GROUPS = GROUP_ORDER as [GroupId, ...GroupId[]];
const text = (max: number) => z.string().trim().max(max);

export const sitePageSchema = z.object({
  group: z.enum(GROUPS).optional(),
  ar: text(30).optional(),
  photo: z.enum(SITE_PHOTO_KEYS as [PhotoKey, ...PhotoKey[]]).optional(),
  line: text(160).optional(),
  who: z.array(z.enum(AUDIENCE_ORDER as [Audience, ...Audience[]])).max(3).optional(),
  level: text(60).optional(),
  suits: z.array(text(160)).max(8).optional(),
  work: z.array(text(160)).max(12).optional(),
  lesson: text(600).optional(),
  time: text(400).optional(),
  faq: z.array(z.object({ q: text(160), a: text(600) })).max(8).optional(),
});

export type SitePage = z.infer<typeof sitePageSchema>;

/** What the database function `site_courses()` returns for one published course of the owner's academy. */
export type SiteCourseRow = {
  slug: string;
  title: string;
  summary: string | null;
  description: string | null;
  site_page: unknown;
  /** Lesson titles, in order, used as "what the student works on" when the owner has not written that list. */
  work: string[] | null;
  published_at: string | null;
};

/** Anything stored that no longer fits the rules is ignored as a whole, never half-trusted. */
export function parseSitePage(raw: unknown): SitePage {
  const r = sitePageSchema.safeParse(raw ?? {});
  return r.success ? r.data : {};
}

/** One entry per non-blank line, trimmed. */
export const linesOf = (value: string): string[] =>
  value
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

/** "Question | Answer" on each line. A line with no bar is an error the owner can fix, not something to guess at. */
export function parseFaq(value: string): { ok: true; faq: { q: string; a: string }[] } | { ok: false; line: number } {
  const faq: { q: string; a: string }[] = [];
  const lines = linesOf(value);
  for (let i = 0; i < lines.length; i++) {
    const at = lines[i].indexOf("|");
    const q = at < 0 ? "" : lines[i].slice(0, at).trim();
    const a = at < 0 ? "" : lines[i].slice(at + 1).trim();
    if (!q || !a) return { ok: false, line: i + 1 };
    faq.push({ q, a });
  }
  return { ok: true, faq };
}

export const faqToText = (faq: { q: string; a: string }[] | undefined): string => (faq ?? []).map((f) => `${f.q} | ${f.a}`).join("\n");

/** Reads the dashboard form. Returns the page to store, or the first thing that is wrong in words the owner can act on. */
export function sitePageFromForm(fd: FormData): { ok: true; page: SitePage } | { ok: false; message: string } {
  const get = (k: string) => String(fd.get(k) ?? "").trim();
  const faq = parseFaq(get("faq"));
  if (!faq.ok) return { ok: false, message: `Question ${faq.line} needs a bar between the question and the answer, like: Question | Answer.` };
  const candidate: Record<string, unknown> = {
    group: get("group") || undefined,
    ar: get("ar") || undefined,
    photo: get("photo") || undefined,
    line: get("line") || undefined,
    who: AUDIENCE_ORDER.filter((a) => fd.getAll("who").includes(a)),
    level: get("level") || undefined,
    suits: linesOf(get("suits")),
    work: linesOf(get("work")),
    lesson: get("lesson") || undefined,
    time: get("time") || undefined,
    faq: faq.faq,
  };
  const r = sitePageSchema.safeParse(candidate);
  if (!r.success) {
    const where = String(r.error.issues[0]?.path[0] ?? "");
    const label: Record<string, string> = {
      group: "The group", ar: "The Arabic word is too long (30 characters at most)", photo: "That photograph", line: "The card line is too long (160 characters at most)",
      who: "Who it is for", level: "The level is too long (60 characters at most)",
      suits: "Who it suits: at most 8 lines of 160 characters", work: "What students work on: at most 12 lines of 160 characters",
      lesson: "The lesson description is too long (600 characters at most)", time: "The time estimate is too long (400 characters at most)",
      faq: "Questions: at most 8, each question 160 characters and each answer 600",
    };
    return { ok: false, message: `${label[where] ?? "Something on this form"} is not right.` };
  }
  // Drop empty lists and blanks so the stored page holds only what the owner actually wrote.
  const page = Object.fromEntries(Object.entries(r.data).filter(([, v]) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== ""))) as SitePage;
  return { ok: true, page };
}

const firstSentence = (s: string) => s.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? s;

/** Long text cut at the end of a sentence when there is one, otherwise at a word, so the answer never stops mid-word. */
function fit(value: string, max: number): string {
  const t = value.trim();
  if (t.length <= max) return t;
  const head = t.slice(0, max);
  const stop = Math.max(head.lastIndexOf(". "), head.lastIndexOf("! "), head.lastIndexOf("? "));
  if (stop > max * 0.5) return head.slice(0, stop + 1);
  const space = head.lastIndexOf(" ");
  return `${head.slice(0, space > 0 ? space : max - 1).trimEnd()}.`;
}

/** The website course made from one dashboard row. Facts the owner has not written stay empty and are left off the page. */
export function toSiteCourse(row: SiteCourseRow): Course {
  const page = parseSitePage(row.site_page);
  const group = page.group ?? "reading";
  const photo = page.photo ?? GROUP_PHOTO[group];
  const title = row.title.trim();
  const description = (row.description ?? "").trim();
  const summary = (row.summary ?? "").trim();
  const answer = fit(description || summary || title, 600);
  const lessons = (row.work ?? []).map((l) => l.trim()).filter(Boolean);
  return {
    slug: row.slug,
    group,
    name: title,
    intent: `${title.toLowerCase()} online`,
    title,
    seoTitle: title.length <= 48 ? `${title} Online with a Live Teacher` : title,
    description: fit(summary || firstSentence(description) || title, 160),
    answer,
    ar: page.ar ?? "",
    who: AUDIENCE_ORDER.filter((a) => page.who?.includes(a)),
    level: page.level ?? "",
    suits: page.suits ?? [],
    work: page.work && page.work.length ? page.work : lessons,
    lesson: page.lesson ?? "",
    time: page.time ?? "",
    faq: page.faq ?? [],
    next: [],
    poster: { photo, pos: PHOTOS[photo].pos, line: page.line ?? "" },
  };
}

/**
 * The full list the website shows: the written courses first and untouched, then the owner's own published courses in the order they
 * were published. A slug the written list already has is never replaced, so a dashboard course that shares a web address with a written
 * page cannot change it.
 */
export function mergeSiteCourses(rows: SiteCourseRow[], base: Course[] = COURSES): Course[] {
  const taken = new Set(base.map((c) => c.slug));
  const extra: Course[] = [];
  for (const row of rows) {
    if (taken.has(row.slug)) continue;
    taken.add(row.slug);
    extra.push(toSiteCourse(row));
  }
  return [...base, ...extra];
}
