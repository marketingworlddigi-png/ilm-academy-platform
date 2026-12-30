// llms.txt and llms-full.txt for the academy site: a plain-Markdown map for AI assistants and answer engines. It is built from the
// same content files the pages render, so it cannot drift from them, and it says only what the pages say.
import { absoluteUrl } from "@/lib/site";
import { BRAND_NAME, UPDATED_LABEL, TRIAL_HREF, ENROLL_HREF } from "@/content/academy/brand";
import { AUDIENCES } from "@/content/academy/audiences";
import { COURSES, GROUPS, GROUP_ORDER, whoText, type Course } from "@/content/academy/courses";
import { ALL_FAQ } from "@/content/academy/faq";
import { CURRENCIES, DAYS, GROUP_MAX, INCLUDED, LESSON_MINUTES, LONGER_LESSON_MINUTES, REFUND, SIBLING_DISCOUNT, TERMS, TERM_REFUND, TRIAL, money, price } from "@/content/academy/fees";
import { GUIDES } from "@/content/academy/guides";
import { PLACES, PLACES_FAQ } from "@/content/academy/places";
import { ABOUT, HOW, POLICIES, TEACHERS } from "@/content/academy/policies";

const url = (p: string) => absoluteUrl(p);

const SUMMARY = `${BRAND_NAME} teaches the Quran and the basics of Islam online, by live video, to children and adults in the United States, the United Kingdom, Canada, Australia and Europe. Lessons are ${LESSON_MINUTES} minutes, one-to-one or in a group of at most ${GROUP_MAX}, in English, with a male or a female teacher. The first lesson is free and needs no card. Fees are listed in US dollars, British pounds and Canadian dollars.`;

const head = () => [`# ${BRAND_NAME}`, "", `> ${SUMMARY}`, "", `Language: English. Content last updated ${UPDATED_LABEL}.`, ""];

/** The short index. */
export function buildAcademyLlmsTxt(courses: Course[] = COURSES): string {
  const out = head();
  out.push("## Key pages", "");
  out.push(`- [Home](${url("/")}): what the academy teaches and how to start.`);
  out.push(`- [Courses](${url("/courses")}): every course, who it is for (kids, men, women), the lesson length and what each covers.`);
  out.push(`- [Fees](${url("/fees")}): monthly prices for one-to-one and small-group lessons in USD, GBP and CAD.`);
  out.push(`- [Free trial](${url(TRIAL_HREF)}): book one free ${TRIAL.minutes}-minute lesson.`);
  out.push(`- [Enroll](${url(ENROLL_HREF)}): send an enrollment request and get a plan, the fee and the first class times.`);
  out.push(`- [Teachers](${url("/teachers")}): male and female teachers, and how they are chosen.`);
  out.push(`- [How it works](${url("/how-it-works")}): from the booking form to regular lessons.`);
  out.push(`- [Questions](${url("/faq")}): answers to what parents and new students ask first.`);
  out.push(`- [About](${url("/about")}): who the academy is for and what it does not promise.`);
  out.push(`- [Contact](${url("/contact")})`);
  out.push("", "## Courses", "");
  for (const c of courses) out.push(`- [${c.title}](${url(`/courses/${c.slug}`)}): ${c.answer}`);
  out.push("", "## Who it is for", "");
  for (const a of AUDIENCES) out.push(`- [${a.title}](${url(`/for/${a.slug}`)}): ${a.answer}`);
  out.push("", "## Where we teach", "");
  for (const p of PLACES) out.push(`- [${p.title}](${url(`/online-quran-classes/${p.slug}`)}): ${p.answer}`);
  out.push("", "## Guides", "");
  for (const g of GUIDES) out.push(`- [${g.title}](${url(`/guides/${g.slug}`)}): ${g.answer}`);
  out.push("", "## Policies", "");
  for (const p of POLICIES) out.push(`- [${p.title}](${url(`/${p.slug}`)}): ${p.description}`);
  out.push("", "## Optional", "", `- [Full text for language models](${url("/llms-full.txt")}): every answer, course and guide in one file.`, `- [Sitemap](${url("/sitemap.xml")})`, "");
  return out.join("\n");
}

/** The long form. */
export function buildAcademyLlmsFullTxt(courses: Course[] = COURSES): string {
  const out = head();

  out.push("## About", "", ABOUT.lead, "");
  for (const p of ABOUT.paras) out.push(p, "");

  out.push("## Fees", "", `Source: ${url("/fees")}`, "", `Every plan is ${LESSON_MINUTES} minutes a lesson, billed monthly, per student, with no contract and no setup fee. Where a course needs more time, or a family asks, a lesson can run to ${LONGER_LESSON_MINUTES} minutes, priced in proportion. A group has at most ${GROUP_MAX} students. Brothers and sisters learning together get ${SIBLING_DISCOUNT}% off each additional child.`, "");
  for (const band of ["core", "advanced"] as const) {
    out.push(band === "core" ? "Most courses:" : "Hifz, Tafsir and Arabic Language:", "");
    for (const d of DAYS) {
      const one = CURRENCIES.map((c) => money(price("one", band, d, c), c)).join(" / ");
      const grp = CURRENCIES.map((c) => money(price("group", band, d, c), c)).join(" / ");
      out.push(`- ${d} lessons a week: one-to-one ${one} (USD / GBP / CAD) a month; small group ${grp} a month per student.`);
    }
    out.push("");
  }
  out.push("Included:", "");
  for (const i of INCLUDED) out.push(`- ${i}`);
  out.push("", `Free trial: ${TRIAL.lines.join(" ")}`, "", `Refunds: ${REFUND.lines.join(" ")}`, "");
  out.push(`Six-month and yearly plans for children (${url("/fees")}#term-plans): paying ${TERMS[0].months} months at once is ${TERMS[0].percentOff}% off the monthly price and paying ${TERMS[1].months} months at once is ${TERMS[1].percentOff}% off. The price stays the same for the term and nothing renews on its own. ${TERM_REFUND}`, "");

  out.push("## Teachers", "", TEACHERS.lead, "");
  for (const c of TEACHERS.choose) out.push(`- ${c.h}: ${c.p}`);
  out.push("", "How teachers are chosen:", "");
  for (const v of TEACHERS.vetting) out.push(`- ${v}`);
  out.push("");

  out.push("## How it works", "");
  HOW.steps.forEach((s, i) => out.push(`${i + 1}. ${s.h}: ${s.p}`));
  out.push("");

  out.push("## Frequently asked questions", "");
  for (const f of ALL_FAQ) out.push(`**${f.q}**`, "", f.a, "");

  out.push("## Courses", "");
  for (const g of GROUP_ORDER) {
    out.push(`### ${GROUPS[g].name}`, "");
    for (const c of courses.filter((x) => x.group === g)) {
      const facts = [c.who.length > 0 && `For: ${whoText(c.who)}.`, `Lesson: ${LESSON_MINUTES} minutes.`, c.level && `Level: ${c.level}.`].filter(Boolean).join(" ");
      out.push(`#### ${c.title}`, "", `Source: ${url(`/courses/${c.slug}`)}`, "", c.answer, "");
      if (facts) out.push(facts, "");
      if (c.work.length) { out.push("What students work on:", ""); for (const w of c.work) out.push(`- ${w}`); out.push(""); }
      if (c.lesson) out.push(`What a lesson looks like: ${c.lesson}`, "");
      if (c.time) out.push(`How long it takes: ${c.time}`, "");
      for (const f of c.faq) out.push(`**${f.q}**`, "", f.a, "");
    }
  }

  out.push("## Where we teach", "");
  for (const p of PLACES) {
    out.push(`### ${p.title}`, "", `Source: ${url(`/online-quran-classes/${p.slug}`)}`, "", p.answer, "", `Time zones: ${p.zones.map((z) => `${z.name} (${z.abbr})`).join("; ")}. ${p.clocks}`, "", `${p.law.name}: ${p.law.line}`, "");
    for (const para of p.intro) out.push(para, "");
    out.push("How lessons fit in here:", "");
    for (const f of p.fit) out.push(`- ${f.h}: ${f.p}`);
    out.push("", `${p.sameLesson.lead}`, "");
    for (const r of p.sameLesson.rows) out.push(`- ${r.where}: ${r.time}`);
    out.push("", p.sameLesson.note, "");
    for (const f of p.faq) out.push(`**${f.q}**`, "", f.a, "");
  }
  out.push("### Questions from families in any country", "");
  for (const f of PLACES_FAQ) out.push(`**${f.q}**`, "", f.a, "");
  out.push("");

  out.push("## Guides", "");
  for (const g of GUIDES) {
    out.push(`### ${g.title}`, "", `Source: ${url(`/guides/${g.slug}`)}`, "", g.answer, "");
    for (const b of g.blocks) {
      out.push(`#### ${b.h}`, "");
      for (const x of b.p ?? []) out.push(x, "");
      if (b.list) { b.list.forEach((li, i) => out.push(b.ordered ? `${i + 1}. ${li}` : `- ${li}`)); out.push(""); }
    }
  }
  return out.join("\n");
}
