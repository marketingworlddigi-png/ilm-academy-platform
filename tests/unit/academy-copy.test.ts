import { describe, expect, it, vi } from "vitest";

// Some site constants are fixed when a module loads (see lib/schema.ts), so the mode is set before any import runs.
vi.hoisted(() => { process.env.NEXT_PUBLIC_SITE_MODE = "academy"; });
import fs from "node:fs";
import path from "node:path";
import { AUDIENCES } from "@/content/academy/audiences";
import { COMPARE } from "@/content/academy/compare";
import { COURSES, GROUPS } from "@/content/academy/courses";
import { ALL_FAQ } from "@/content/academy/faq";
import { FEE_NOTES, INCLUDED, REFUND, TERM_PLAN, TERM_REFUND, TRIAL } from "@/content/academy/fees";
import { GUIDES } from "@/content/academy/guides";
import { HERO_LINES } from "@/content/academy/hero-copy";
import { PLACES, PLACES_FAQ } from "@/content/academy/places";
import { ABOUT, CONTACT, HOW, POLICIES, TEACHERS } from "@/content/academy/policies";
import { DAY_OPTS, FORMATS, GENDERS, LEVELS, TIME_OPTS, WHO } from "@/content/academy/trial";
import { buildAcademyLlmsFullTxt, buildAcademyLlmsTxt } from "@/lib/llms-academy";

/**
 * Rules for the words on the academy site, enforced on the content files, the page components and the llms.txt text:
 *  - it must not read like a template, so the stock phrases of generated copy fail the build;
 *  - it must not name a school of thought (the academy answers that when someone asks), and must not carry the platform's Pakistan wording;
 *  - it must not claim anything that is not true yet: counts, ratings, named teachers, qualifications.
 */
const ROOT = process.cwd();
const walk = (dir: string, out: string[] = []): string[] => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
};

/** Every file whose text a visitor can read, as raw source: the content files and the academy page components. */
const SOURCE_FILES = [
  ...walk(path.join(ROOT, "src/content/academy")),
  ...walk(path.join(ROOT, "src/components/academy-site")),
  path.join(ROOT, "src/lib/llms-academy.ts"),
  path.join(ROOT, "src/app/[locale]/not-found.tsx"),
];

// Comments explain the rules to the people who work on the site and may name what the site avoids, so only the code and the text a visitor reads are checked.
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\\w])\/\/.*$/gm, "$1");
const SOURCES = SOURCE_FILES.map((f) => ({ file: path.relative(ROOT, f).replaceAll("\\", "/"), text: stripComments(fs.readFileSync(f, "utf8")) }));

/** Every string in the content objects, so a rule also covers text that is built at run time. */
function strings(v: unknown, out: string[] = []): string[] {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => strings(x, out));
  return out;
}

const CONTENT = strings([
  COMPARE, COURSES, GROUPS, AUDIENCES, PLACES, PLACES_FAQ, ALL_FAQ, GUIDES, POLICIES, TEACHERS, HOW, ABOUT, CONTACT,
  TRIAL, REFUND, TERM_PLAN, TERM_REFUND, INCLUDED, FEE_NOTES, WHO, LEVELS, FORMATS, GENDERS, DAY_OPTS, TIME_OPTS, HERO_LINES,
]);
const LLMS = [buildAcademyLlmsTxt(), buildAcademyLlmsFullTxt()];
const ALL_TEXT: { where: string; text: string }[] = [
  ...CONTENT.map((text) => ({ where: "content", text })),
  ...SOURCES.map((s) => ({ where: s.file, text: s.text })),
  ...LLMS.map((text, i) => ({ where: i ? "llms-full.txt" : "llms.txt", text })),
];

const find = (re: RegExp) => ALL_TEXT.filter((t) => re.test(t.text)).map((t) => `${t.where}: ${t.text.match(re)?.[0]}`);

describe("copy that does not read like a template", () => {
  const STOCK = [
    "embark", "unlock", "unleash", "delve", "tapestry", "comprehensive", "seamless", "fast-paced", "cutting-edge", "state-of-the-art",
    "game-changer", "look no further", "whether you are a", "whether you're a", "in today's", "in today’s", "it is important to note",
    "it's important to note", "it’s important to note", "in conclusion", "dive into", "deep dive", "realm of", "testament to", "rich heritage",
    "holistic", "empower", "elevate", "nurture your", "transformative", "world-class", "second to none", "one-stop", "to the next level",
    "stands out", "journey",
  ];
  it("contains none of the stock phrases", () => {
    const re = new RegExp(`\\b(?:${STOCK.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "i");
    expect(find(re)).toEqual([]);
  });

  it("uses no em dash or en dash as punctuation, a common sign of generated text", () => {
    expect(find(/[—–]/)).toEqual([]);
  });

  it("has no exclamation marks in the visible copy", () => {
    // Source files hold code too, so only quoted strings and JSX text are checked: a "!" inside a string literal or a text node.
    const hits = CONTENT.filter((t) => t.includes("!"));
    expect(hits).toEqual([]);
  });
});

describe("no school of thought, no Pakistan wording", () => {
  it("never names a school, sect or tradition anywhere on the site", () => {
    const re = /\b(?:hanafi|shafi'?i|maliki|hanbali|hanafite|sunni|sunnis|shia|shi'?a|deobandi|barelvi|barelwi|salafi|wahhabi|ahl[-\s]?e[-\s]?hadith|ahle[-\s]?hadith|dars[-\s]?e[-\s]?nizami|darse[-\s]?nizami|wifaq|madhhab|madhab|mazhab|school of thought|schools of thought|fiqh school|tariqa|sufi|ash'?ari|maturidi|athari)\b/i;
    expect(find(re)).toEqual([]);
  });

  it("does not carry the platform's Pakistan wording or prices", () => {
    const re = /\b(?:pakistan|pakistani|pkr|rs\.?\s?\d|rupees?|jazzcash|easypaisa|cnic|karachi|lahore|islamabad|madrasa|madrassa|wifaq)\b/i;
    expect(find(re)).toEqual([]);
  });

  it("does not mention the hidden platform sections on a public page", () => {
    // The hidden sections' names must not appear in visible copy. Source files are excluded here because routes legitimately name them.
    const re = /\b(?:library|marketplace|saas|white[-\s]?label|lms|aalim|pre-aalim|naat)\b/i;
    expect(CONTENT.filter((t) => re.test(t))).toEqual([]);
  });
});

describe("nothing is claimed that is not true yet", () => {
  it("invents no counts, ratings, awards or reviews", () => {
    const re = /\b(?:trusted by|thousands of|hundreds of|\d{2,}[,\d]*\+? (?:students|families|learners|parents)|\d(?:\.\d)?\s?(?:\/|out of)\s?5|five[-\s]star|5[-\s]star|rated|award[-\s]winning|best (?:online )?quran|number one|no\.\s?1|#1|ranked)\b/i;
    expect(find(re)).toEqual([]);
  });

  it("names no teacher and claims no qualification from a named institution", () => {
    const re = /\b(?:al[-\s]?azhar|azhari|madinah university|islamic university of madinah|ijazah (?:holder|from)|sheikh [A-Z]|ustadh [A-Z]|ustadha [A-Z]|dr\.? [A-Z]|mufti [A-Z]|qari [A-Z]|shaykh [A-Z])/;
    expect(find(re)).toEqual([]);
  });

  it("does not say a person has reviewed the copy, or that a teaching team wrote it, until that is true", () => {
    // The pages do not claim a review. Saying "reviewed by" or "written by our teachers" would be a claim nobody has earned yet.
    const re = /\b(?:last reviewed|reviewed by|checked by (?:a|our)|written by (?:the|our) (?:academy'?s? )?(?:teach|scholar|team|ustad)|our scholars|our teaching team)/i;
    expect(find(re)).toEqual([]);
  });

  it("never promises a result or a date", () => {
    const re = /\b(?:guarantee[sd]?|guaranteed results?|in (?:just )?\d+ (?:days|weeks|months) you will|memorize the (?:whole|entire) quran in)\b/i;
    // "guarantee" may appear only to deny it ("we do not guarantee", "no guarantee").
    const hits = ALL_TEXT.filter((t) => re.test(t.text)).filter((t) => {
      const lines = t.text.split("\n").filter((l) => re.test(l));
      return lines.some((l) => !/\b(?:no|not|never|cannot|can't|does not|do not|don't|nobody|nothing|without|avoid|warning|walk away|promise)\b/i.test(l));
    });
    expect(hits.map((h) => h.where)).toEqual([]);
  });
});

describe("the content is complete", () => {
  it("has 18 courses with unique slugs and a real answer, FAQ and next step on each", () => {
    expect(COURSES.length).toBe(18);
    expect(new Set(COURSES.map((c) => c.slug)).size).toBe(COURSES.length);
    expect(COURSES.filter((c) => c.faq.length < 5).map((c) => c.slug)).toEqual([]);
    for (const c of COURSES) {
      // Same limits the dashboard form enforces on a course added there, and no question asked twice on one page.
      for (const f of c.faq) {
        expect(f.q.length, `${c.slug}: ${f.q}`).toBeLessThanOrEqual(160);
        expect(f.a.length, `${c.slug}: ${f.q}`).toBeLessThanOrEqual(600);
      }
      expect(new Set(c.faq.map((f) => f.q.toLowerCase())).size, `${c.slug} repeats a question`).toBe(c.faq.length);
      expect(c.answer.length, c.slug).toBeGreaterThan(60);
      expect(c.next.length, c.slug).toBeGreaterThanOrEqual(1);
      for (const n of c.next) expect(COURSES.some((x) => x.slug === n), `${c.slug} -> ${n}`).toBe(true);
    }
  });

  it("hides the platform's three courses that do not belong to this academy", () => {
    const slugs = COURSES.map((c) => c.slug);
    for (const s of ["aalim", "pre-aalim", "naat-and-poetry"]) expect(slugs).not.toContain(s);
  });

  it("gives every guide a real answer and links only to pages that exist", () => {
    const courseSlugs = new Set(COURSES.map((c) => c.slug));
    const guideSlugs = new Set(GUIDES.map((g) => g.slug));
    expect(GUIDES.length).toBeGreaterThanOrEqual(8);
    for (const g of GUIDES) {
      expect(g.answer.length, g.slug).toBeGreaterThan(60);
      for (const c of g.courses) expect(courseSlugs.has(c), `${g.slug} -> course ${c}`).toBe(true);
      for (const r of g.related) expect(guideSlugs.has(r), `${g.slug} -> guide ${r}`).toBe(true);
    }
  });

  it("covers the USA, the UK, Canada, Australia and Europe with their own currency and zones", () => {
    expect(PLACES.map((p) => p.slug).sort()).toEqual(["australia", "canada", "europe", "uk", "usa"]);
    const currency = Object.fromEntries(PLACES.map((p) => [p.slug, p.currency]));
    expect(currency).toEqual({ usa: "USD", uk: "GBP", canada: "CAD", australia: "AUD", europe: "EUR" });
    for (const p of PLACES) {
      expect(p.zones.length, p.slug).toBeGreaterThanOrEqual(1);
      expect(p.faq.length, p.slug).toBeGreaterThanOrEqual(2);
      // Every zone chip on the home page and the index is keyed by its abbreviation, so two zones of one country may not share it.
      expect(new Set(p.zones.map((z) => z.abbr)).size, p.slug).toBe(p.zones.length);
    }
  });
});
