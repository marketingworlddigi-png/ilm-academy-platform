// llms.txt and llms-full.txt: a plain-Markdown map of the site written for AI assistants and answer engines.
// llms.txt is a short index of the pages worth citing; llms-full.txt carries the substance (answers, definitions, subject overviews)
// so a model can answer a question about Islamic courses, the Darse Nizami or this site without crawling every page.
// Everything comes from the same content files the pages render, in English, so it can never drift from the site.
import { defaultLocale, href } from "@/lib/i18n/config";
import { absoluteUrl } from "@/lib/site";
import { SITE_DESCRIPTION, SITE_NAME, CONTENT_UPDATED } from "@/lib/schema";
import { SUBJECTS } from "@/content/subjects";
import { GUIDES } from "@/content/guides";
import { PROGRAMS } from "@/content/programs";
import { GLOSSARY } from "@/content/glossary";
import { FAQ_GROUPS } from "@/content/site-pages";
import { isAcademyMode } from "@/lib/site-mode";
import { buildAcademyLlmsFullTxt, buildAcademyLlmsTxt } from "@/lib/llms-academy";
import type { Course } from "@/content/academy/courses";

const url = (p: string) => absoluteUrl(href(defaultLocale, p));

const KEY_PAGES: Array<[string, string, string]> = [
  ["/programs", "Course topics", "The kinds of course academies teach online: Qur'an reading and Tajweed, Hifz, Arabic, hadith, fiqh, tafsir, aqidah, worship and character, and the full Aalim programme, each with typical duration and who it suits."],
  ["/courses", "Courses", "Lesson-by-lesson courses from approved academies and teachers, with quizzes, assignments and verifiable certificates."],
  ["/darse-nizami", "The Darse Nizami", "What the eight-year Aalim course is, how its years are arranged and what is studied in each."],
  ["/library", "Library", "Books and notes organised by board, darja and subject, read online in the browser reader."],
  ["/subjects", "Subjects", "The ten core subjects of the Darse Nizami, each with a study guide."],
  ["/guides", "Study guides", "Long-form guidance on reading a kitab, memorising, choosing a course and more."],
  ["/glossary", "Glossary", "Plain-language definitions of the terms a student of the Islamic sciences meets."],
  ["/how-it-works", "How it works", "How to start: choose what to study, read, take a course, earn a certificate."],
  ["/pricing", "Pricing", "Free access and Premium plans, paid by bank transfer, JazzCash or Easypaisa."],
  ["/for-academies", "For academies and teachers", "How a madrasa, institute or teacher registers, is approved and publishes courses."],
  ["/copyright", "Copyright", "What the library access levels mean and how a rights holder can get in touch."],
  ["/photo-credits", "Photo credits", "The photographer, licence and original source of every photograph on the site."],
  ["/about", "About", "Why Ilm Academy exists and the principles it works by."],
  ["/faq", "FAQ", "Answers to common questions about the courses, the Darse Nizami, the library, payment and accounts."],
];

const head = () => [
  `# ${SITE_NAME}`,
  "",
  `> ${SITE_DESCRIPTION}`,
  "",
  "Ilm Academy offers courses in Qur'an recitation and Tajweed, Hifz, Arabic, hadith, fiqh, tafsir and aqidah, short courses on worship and character, and the full eight-year Darse Nizami (Aalim). Courses are published by approved academies and teachers, not by Ilm Academy itself. A completion certificate records a course completed and is not a board qualification or an ijazah.",
  "",
  `Primary language: English (Pakistan). Urdu and Arabic versions exist at /ur-pk and /ar and are being reviewed. Content last reviewed ${CONTENT_UPDATED}.`,
  "",
];

/** The short index. */
export function buildLlmsTxt(courses?: Course[]): string {
  if (isAcademyMode()) return buildAcademyLlmsTxt(courses);
  const out = head();
  out.push("## Key pages", "");
  for (const [p, name, d] of KEY_PAGES) out.push(`- [${name}](${url(p)}): ${d}`);
  out.push("", "## Course topics", "");
  for (const p of PROGRAMS) out.push(`- [${p.name} (${p.ar})](${url(`/programs/${p.slug}`)}): ${p.blurb} Typical duration: ${p.duration}.`);
  out.push("", "## Subjects", "");
  for (const s of SUBJECTS) out.push(`- [${s.en} (${s.ar})](${url(`/subjects/${s.slug}`)}): ${s.field}`);
  out.push("", "## Study guides", "");
  for (const g of GUIDES) out.push(`- [${g.title}](${url(`/guides/${g.slug}`)}): ${g.dek}`);
  out.push("", "## Optional", "", `- [Full text for language models](${absoluteUrl("/llms-full.txt")}): answers, definitions and subject overviews in one file.`, `- [Sitemap](${absoluteUrl("/sitemap.xml")})`, "");
  return out.join("\n");
}

/** The long form: every answer, definition and overview in one Markdown file. */
export function buildLlmsFullTxt(courses?: Course[]): string {
  if (isAcademyMode()) return buildAcademyLlmsFullTxt(courses);
  const out = head();
  out.push("## Frequently asked questions", "");
  for (const g of FAQ_GROUPS) {
    out.push(`### ${g.title}`, "");
    for (const f of g.items) out.push(`**${f.q}**`, "", f.a, "");
  }
  out.push("## Glossary", "");
  for (const g of GLOSSARY) {
    out.push(`### ${g.title}`, "");
    for (const t of g.terms) out.push(`- **${t.en}** (${t.ar}): ${t.def}`);
    out.push("");
  }
  out.push("## Subjects", "");
  for (const s of SUBJECTS) {
    out.push(`### ${s.en} (${s.ar})`, "", `Source: ${url(`/subjects/${s.slug}`)}`, "", `${s.field} Usually met: ${s.stage}`, "");
    for (const p of s.overview) out.push(p, "");
    if (s.texts.length) {
      out.push("Commonly studied texts:", "");
      for (const x of s.texts) out.push(`- ${x.name}${x.by ? `, ${x.by}` : ""}: ${x.note}`);
      out.push("");
    }
    if (s.faq.length) for (const f of s.faq) out.push(`**${f.q}**`, "", f.a, "");
  }
  out.push("## Course topics", "", "These are the kinds of course online Islamic academies teach. Durations, ages and class lengths are typical figures; each academy that publishes a course sets its own. Ilm Academy lists courses and does not teach them.", "");
  for (const p of PROGRAMS) {
    out.push(`### ${p.name} (${p.ar})`, "", `Source: ${url(`/programs/${p.slug}`)}`, "", p.blurb, "", `Typical duration: ${p.duration}. Class length: ${p.session}. Suited to: ${p.who}.`, "", "Usually covers:", "");
    for (const x of p.topics) out.push(`- ${x}`);
    out.push("");
  }
  out.push("## Study guides", "");
  for (const g of GUIDES) {
    out.push(`### ${g.title}`, "", `Source: ${url(`/guides/${g.slug}`)}`, "", g.dek, "", g.intro, "");
    for (const sec of g.sections) {
      out.push(`#### ${sec.h}`, "");
      for (const p of sec.p ?? []) out.push(p, "");
      if (sec.list) { sec.list.forEach((li, i) => out.push(sec.ordered ? `${i + 1}. ${li}` : `- ${li}`)); out.push(""); }
      if (sec.callout) out.push(`> ${sec.callout.title}: ${sec.callout.text}`, "");
    }
  }
  return out.join("\n");
}
