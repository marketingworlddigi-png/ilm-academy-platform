import Link from "next/link";
import type { CSSProperties } from "react";
import { href, htmlLangOf, isLocale } from "@/lib/i18n/config";
import { getT, msg } from "@/lib/i18n/t";
import { Arrow, rich } from "@/lib/i18n/rich";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { alternatesFor } from "@/lib/seo";
import { createPublicClient } from "@/lib/supabase/public";
import { listBoards, listLevels, listSubjectsForLevel, nameFor } from "@/modules/library/queries";
import { listActivePlans, type Plan } from "@/modules/payments/queries";
import { formatPkr, periodLabel } from "@/modules/payments/format";
import { Badge, Button, CourseCard } from "@/components/ui";
import { HeroGallery } from "@/components/hero-gallery";
import { GeoStar, SubjectMarquee } from "@/components/ornaments";
import { ContinueCard } from "@/components/continue-card";
import { JsonLd } from "@/components/json-ld";
import { courseIsPremium } from "@/modules/courses/access";
import { listCourses } from "@/modules/courses/listing";
import { SUBJECTS, subjectName } from "@/content/subjects";
import { GUIDES } from "@/content/guides";
import { FAQ_GROUPS } from "@/content/site-pages";
import { QuickAnswer } from "@/components/quick-answer";
import { BannerSection } from "@/components/banner-section";
import { ProgramCard } from "@/components/program-card";
import { ProgramShelf } from "@/components/program-shelf";
import { CATEGORIES, PROGRAMS, SHELF_TABS, flagTabs, programBySlug } from "@/content/programs";
import { WhyChoose } from "@/components/why-choose";
import { AcademyCourseNote, AcademyDemo, AcademyNote } from "@/components/academy-demo";
import { LessonDemo } from "@/components/lesson-demo";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { AcademyHome, HOME_META } from "@/components/academy-site/pages/home";

export const revalidate = 300;

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  if (isAcademyMode()) return academyMeta({ path: "/", title: HOME_META.title, description: HOME_META.description });
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getT(locale);
  return {
    title: { absolute: t("Ilm Academy: Islamic courses online, from the Qur'an to the Darse Nizami") },
    description: t("Ilm Academy is an online home for Islamic learning: courses in Qur'an recitation and Tajweed, Hifz, Arabic, hadith, fiqh, tafsir and aqidah, the full eight-year Darse Nizami, a library of books and notes, and study guides in English, Urdu and Arabic."),
    alternates: alternatesFor(locale, "/"),
  };
}

const STEPS = [
  [msg("Pick what to study"), msg("Choose a course topic or, for the Darse Nizami, your board and darja. The library and courses follow your choice.")],
  [msg("Learn at your pace"), msg("Watch lessons, read the book pages they point to, take the tests and keep your own notes.")],
  [msg("Finish and get certified"), msg("Complete every lesson and pass the tests to earn a certificate anyone can verify online.")],
] as const;

const faqItem = (id: string, n: number) => FAQ_GROUPS.find((g) => g.id === id)!.items[n];

// The questions a new visitor asks first (what can I study, do I need Arabic), then the Darse Nizami and boards, payment, certificates and academies.
const FAQ = [
  ...[faqItem("topics", 0), faqItem("topics", 1), faqItem("syllabus", 0)].map((f) => [f.q, f.a] as const),
  [msg("Which boards and darajat are covered?"), msg("The library is organised by board and level. Boards and levels appear here as soon as their syllabus has been added, so an empty darja simply means it is still being prepared.")],
  [msg("How do I pay with JazzCash or Easypaisa?"), msg("Choose a plan, send the amount to the account shown at checkout, then enter the transaction ID from the SMS and upload the receipt. We check it and activate Premium once approved.")],
  ...[faqItem("courses", 2)].map((f) => [f.q, f.a] as const),
  [msg("Can my madrasa use Ilm Academy?"), msg("Yes. Register your academy, and once approved you can add teachers, publish courses and run your students, separate from every other academy.")],
] as const;

const AUDIENCES = [
  { word: "طالب", title: msg("Madrasa students"), text: msg("Follow your own board's syllabus year by year, with the books, notes and lessons for your darja together in one place."), path: "/library", tone: "bg-primary-dark text-white", sub: "text-white/75", mark: "text-gold" },
  { word: "متعلّم", title: msg("Part-time learners"), text: msg("Study in the evening or at the weekend. Lessons are short, progress is saved, and a weekly plan fits study around work."), path: "/guides/a-weekly-timetable-for-part-time-students", tone: "bg-plum text-white", sub: "text-white/80", mark: "text-gold" },
  { word: "مبتدئ", title: msg("Adults starting again"), text: msg("Begin from the Qur'an and the Arabic letters, or from sarf and nahw. The study guides explain how a kitab is read."), path: "/subjects", tone: "bg-gold/40 text-ink", sub: "text-ink/75", mark: "text-vermilion" },
  { word: "مدرّس", title: msg("Teachers and madaris"), text: msg("Publish your courses, manage your students and keep your academy separate from every other."), path: "/for-academies", tone: "bg-sheet text-ink", sub: "text-muted", mark: "text-vermilion" },
] as const;

const TRUST = [
  [msg("Approved academies"), msg("Every course is published by an academy or teacher that an administrator has reviewed and approved.")],
  [msg("Certificates anyone can check"), msg("Each certificate carries a code that a teacher, employer or family can verify online.")],
  [msg("Payments checked by a person"), msg("Bank, JazzCash and Easypaisa receipts are reviewed by a person before a plan is activated.")],
  [msg("Academies kept separate"), msg("Each approved academy sees only its own students and courses.")],
] as const;

const LESSON_POINTS = [
  msg("Lessons that follow the syllabus, in order."),
  msg("A short quiz after each lesson."),
  msg("Questions and answers under the lesson."),
  msg("Private notes that stay with the lesson."),
  msg("A certificate you can show and anyone can verify."),
] as const;

/** The three promises beside the academy dashboard: a line icon (24-unit drawing) and the sentence. Mortarboard, shield, books. */
const ACADEMY_POINTS = [
  [<><path d="M2 9l10-5 10 5-10 5z" /><path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5" /><path d="M22 9v6" /></>, msg("Your own courses, lessons and teachers")],
  [<><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /><path d="M9 12l2.2 2.2L15.5 10" /></>, msg("Students and progress kept separate from every other academy")],
  [<><path d="M3 4h4v16H3z" /><path d="M9 4h4v16H9z" /><path d="M15.3 5.6l3.8-1 2.9 14.8-3.8 1z" /></>, msg("The library of books and notes beside your lessons")],
] as const;

const EYEBROW ="text-xs font-semibold uppercase tracking-[0.22em] text-gold-deep";
const delay = (i: number) => ({ "--i": i }) as CSSProperties;

/** The pricing boxes. One set of classes for all three so nothing differs by a pixel: radius, padding, a header row of fixed height (the yearly one carries a badge), and the price line. */
const PLAN_CARD = "m-stand relative flex flex-col rounded-[14px] border p-7";
const PLAN_HEAD = "flex min-h-7 items-center justify-between gap-2";
const PLAN_PRICE = "font-display mt-3 text-5xl leading-[1.15]";

/** Rows for the academy dashboard preview. Titles come from the real subject guides; the lesson and enrolment counts are placeholders. Courses are only ever draft or published. */
const SAMPLE_COURSES = [
  { subject: "nahw", lessons: 24, enrolled: 41, live: true },
  { subject: "sarf", lessons: 18, enrolled: 36, live: true },
  { subject: "fiqh", lessons: 32, enrolled: 27, live: true },
  { subject: "mantiq", lessons: 12, enrolled: 0, live: false },
  { subject: "balaghah", lessons: 20, enrolled: 14, live: true },
] as const;
/** The title the drawn dashboard shows for a sample course: the real subject guide's first text, in Arabic on the Urdu and Arabic pages. */
const sampleTitle = (slug: string, locale: string) => {
  const text = SUBJECTS.find((s) => s.slug === slug)!.texts[0];
  return locale === "en-pk" ? text.name : (text.ar ?? text.name);
};
/** A centred GeoStar that always sits whole inside its section: as tall as the section (never wider than the screen), with a small margin. A fixed rem size is taller than the short banner sections and gets cut off top and bottom. */
const FIT_STAR = "absolute left-1/2 top-1/2 aspect-square h-[min(94%,94vw)] w-auto -translate-x-1/2 -translate-y-1/2";

// Yearly saving against twelve monthly payments, computed from the live plan prices so it can never drift from the pricing table.
function savingPercent(plans: Plan[]): number | null {
  const monthly = plans.find((p) => p.duration_months === 1);
  const yearly = plans.find((p) => p.duration_months === 12);
  if (!monthly || !yearly) return null;
  const pct = Math.round((1 - yearly.price_paisa / (monthly.price_paisa * 12)) * 100);
  return pct > 0 ? pct : null;
}

export default async function Home({ params }: PageProps<"/[locale]">) {
  if (isAcademyMode()) return <AcademyHome />;
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const db = createPublicClient();
  const [boards, plans, coursesRes, courseCount, academyCount] = await Promise.all([
    listBoards(db),
    listActivePlans(db),
    listCourses((cols) => db.from("courses").select(cols)
      .eq("status", "published").is("deleted_at", null).order("published_at", { ascending: false }).limit(3)),
    db.from("courses").select("id", { count: "exact", head: true }).eq("status", "published").is("deleted_at", null),
    db.from("academies").select("id", { count: "exact", head: true }).eq("status", "active").is("deleted_at", null),
  ]);
  // Every published board with its darajat and the number of subjects in each, so the stats can total the subjects across all of them.
  const boardData = await Promise.all(boards.map(async (b) => {
    const lv = await listLevels(db, b.id);
    const lists = await Promise.all(lv.map((l) => listSubjectsForLevel(db, l.id)));
    return { board: b, levels: lv, subjectLists: lists, counts: lists.map((x) => x.length) };
  }));
  // The first board drives the popular chips.
  const board = boards[0] ?? null;
  const { levels, subjectLists } = boardData[0] ?? { levels: [], subjectLists: [] };
  // Popular chips: a few course topics first, then the distinct subjects that actually exist in the library, in syllabus order.
  const topicChips = ["tajweed", "quran-hifz", "aalim"].flatMap((s) => { const p = programBySlug(s); return p ? [{ id: `topic-${s}`, label: t(p.name), to: href(locale, `/programs/${s}`) }] : []; });
  const subjectChips = board
    ? [...new Map(subjectLists.flatMap((xs, i) => xs.map((x) => [x.id, { ...x, levelSlug: levels[i].slug }] as const))).values()].slice(0, 2)
        .map((c) => ({ id: c.id, label: nameFor(c, locale), to: href(locale, `/library/${board.slug}/${c.levelSlug}/${c.slug}`) }))
    : [];
  const chips = [...topicChips, ...subjectChips];
  const courses = coursesRes;
  const saving = savingPercent(plans);
  // Real totals only: a figure that is zero is left out rather than shown as "0".
  const stats = [
    { n: PROGRAMS.length, label: t("Course topics") },
    { n: boardData.flatMap((b) => b.counts).reduce((a, c) => a + c, 0), label: t("Subjects in the library") },
    { n: courseCount.count ?? 0, label: (courseCount.count ?? 0) === 1 ? t("Published course") : t("Published courses") },
    { n: academyCount.count ?? 0, label: (academyCount.count ?? 0) === 1 ? t("Approved academy") : t("Approved academies") },
  ].filter((x) => x.n > 0);
  const featured = GUIDES.slice(0, 3);

  return (
    <main>
      <section className="khatam overflow-hidden text-white">
        <div className="hero-grid relative mx-auto max-w-6xl px-5 pb-12 pt-12 sm:pt-14 lg:pb-12 lg:pt-14">
          <div className="hero-head">
            <p className="rise flex items-center gap-4 text-xs font-semibold uppercase tracking-[0.3em] text-gold" style={delay(0)}><span aria-hidden="true" className="grow-x h-px w-14 bg-gold" />{t("Islamic courses · Online")}</p>
            <h1 className="hero-h1 rise mt-5 max-w-3xl text-[clamp(2.75rem,4.7vw,4.4rem)]" style={delay(1)}>
              {rich(t("Islamic courses online, *taught step by step.*"), "gold-shimmer pe-2")}
            </h1>
            {locale === "ur-pk" ? null : locale === "ar"
              ? <p lang="ar" dir="rtl" className="arabic-title rise mt-3 w-fit text-3xl text-gold sm:text-4xl" style={delay(2)}>من القرآن إلى الدرس النظامي</p>
              : <p lang="ur" dir="rtl" className="urdu rise mt-3 w-fit text-3xl text-gold sm:text-4xl" style={delay(2)}>قرآن سے درسِ نظامی تک</p>}
          </div>

          <div className="hero-media"><HeroGallery locale={locale} /></div>

          <div className="hero-body">
            <p className="rise max-w-xl text-lg leading-relaxed text-white/75" style={delay(3)}>
              {t("Qur'an and Tajweed, Arabic, hadith, fiqh, tafsir and the full Darse Nizami: courses from independent academies and teachers, with books and notes organised by board, level and subject.")}
            </p>
            <form action={href(locale, "/search")} role="search" className="rise mt-6 flex max-w-xl gap-2" style={delay(4)}>
              <input name="q" type="search" aria-label={t("Search books and courses")} placeholder={t("Search a book, subject or course")}
                className="min-w-0 flex-1 rounded-[10px] border border-white/20 bg-sheet px-4 py-3 text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-gold" />
              <Button type="submit" variant="gold">{t("Search")}</Button>
            </form>
            {chips.length > 0 && (
              <div className="rise mt-4 flex flex-wrap items-center gap-2 text-sm" style={delay(5)}>
                <span className="text-white/70">{t("Popular:")}</span>
                {chips.map((c) => (
                  <Link key={c.id} href={c.to} className="rounded-full border border-white/25 px-3 py-1 text-white/90 transition-colors hover:border-gold hover:text-gold">{c.label}</Link>
                ))}
              </div>
            )}
            <div className="rise mt-6 flex flex-wrap gap-3" style={delay(6)}>
              <Button href={href(locale, "/signup")} variant="gold" size="lg">{t("Create free account")}</Button>
              <Button href={href(locale, "/library")} variant="outline" size="lg">{t("Browse the library")}</Button>
            </div>
            <p className="rise mt-4 text-sm text-white/75" style={delay(6)}>
              {t("Want a place quickly?")} <Link href={href(locale, "/quick-admission")} className="font-semibold text-gold underline underline-offset-4 hover:text-white">{t("Quick admission")}</Link>
            </p>
          </div>

          <div className="hero-dock rise" style={delay(7)}>
            <ContinueCard locale={locale} layout="bar" signupHref={href(locale, "/signup")} libraryHref={href(locale, "/library")}
              labels={{ freeWithAccount: t("Free with an account"), startFirst: t("Start your first lesson"), perks: [t("Every book and course marked Free"), t("Your progress saved on every device"), t("Premium whenever you are ready")], createFree: t("Create free account"), browse: t("Browse the library"), continueLearning: t("Continue learning"), courseProgress: t("Course progress"), progressLine: t("{done} of {total} lessons · {percent}%", { done: "{done}", total: "{total}", percent: "{percent}" }), resume: t("Resume") }} />
          </div>
        </div>
        <div className="relative"><SubjectMarquee locale={locale} /></div>
      </section>

      {stats.length > 1 && (
        <section aria-label={t("Ilm Academy in numbers")} className="border-b border-line">
          <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-y-6 px-5 py-8 md:grid-cols-4">
            {stats.map((x) => (
              <div key={x.label} className="flex flex-col-reverse border-s-2 border-gold ps-4">
                <dt className="text-sm text-muted">{x.label}</dt>
                <dd className="font-display text-6xl text-primary-dark">{x.n}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {boards.length > 0 && (
        <section className="border-b border-line bg-sheet/70">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 text-sm">
            <span className={EYEBROW}>{t("Boards")}</span>
            {boards.map((b) => (
              <Link key={b.id} href={href(locale, `/library/${b.slug}`)} className="rounded-full border border-line bg-sheet px-3 py-1 font-semibold text-ink transition-colors hover:border-primary hover:text-primary">{nameFor(b, locale)}</Link>
            ))}
          </div>
        </section>
      )}

      <div className="mx-auto max-w-6xl px-5 pt-14"><QuickAnswer label={t("In short")}>{t("Ilm Academy is an online home for Islamic learning. It offers courses in Qur'an recitation and Tajweed, Arabic, hadith, fiqh, tafsir and aqidah, and the full eight-year Darse Nizami (Aalim) course, taught by approved academies and teachers, with a library of books and notes and long study guides in English, Urdu and Arabic.")}</QuickAnswer></div>

      {/* Course topics: a dark gallery of posters shown a page at a time (three across on wide screens), filtered by group. Durations are typical, and the section says so. */}
      <section aria-labelledby="topics-h" className="khatam mt-14 overflow-x-clip text-white">
        <div className="mx-auto max-w-6xl px-5 pt-20">
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold">{t("Course topics")}</p>
              <h2 id="topics-h" className="m-wipe mt-2 text-4xl sm:text-6xl">{rich(t("From the first letter to the full Aalim course, *start where you are.*"), "gold-shimmer pe-2")}</h2>
              <p className="mt-4 text-lg leading-relaxed text-white/75">{t("These are the kinds of course academies teach online. Pick a topic to see what it covers, who it suits and how long it usually takes.")}</p>
            </div>
            <Link href={href(locale, "/programs")} className="text-sm font-semibold text-gold hover:underline">{t("See all course topics")} <Arrow /></Link>
          </div>
          <p className="mt-4 text-sm text-white/60">{t("Durations, ages and class lengths are typical. Each academy sets its own when it publishes a course.")}</p>
        </div>
        <div className="mx-auto max-w-6xl px-5 pb-20 pt-8">
          <ProgramShelf
            tabs={SHELF_TABS.map((id) => ({ id, label: id === "all" ? t("All") : id === "kids" ? t("For children") : id === "women" ? t("For women") : t(CATEGORIES[id].name) }))}
            items={PROGRAMS.map((p, i) => ({ id: p.slug, tabs: [p.cat, ...flagTabs(p)], node: <ProgramCard p={p} locale={locale} eager={i < 3} /> }))}
            labels={{
              filter: t("Filter course topics"), region: t("Course topics, use the arrows to see more"), prev: t("Previous"), next: t("Next"),
              showing: t("Showing {n} course topics", { n: "{n}" }),
              range: t("{from} to {to} of {total}", { from: "{from}", to: "{to}", total: "{total}" }),
              single: t("{n} of {total}", { n: "{n}", total: "{total}" }),
            }} />
        </div>
      </section>

      {/* Who it is for: one continuous strip of four coloured panels, not four identical cards. */}
      <section className="mx-auto max-w-6xl px-5 py-20">
        <p className={EYEBROW}>{t("Who it is for")}</p>
        <h2 className="m-wipe mt-2 max-w-3xl text-4xl sm:text-6xl">{rich(t("A place for *every kind of student.*"), "text-primary")}</h2>
        <ul className="m-seq mt-10 grid overflow-clip rounded-[14px] border border-line shadow-[0_30px_60px_-40px_rgba(8,47,59,0.6)] sm:grid-cols-2 lg:grid-cols-4">
          {AUDIENCES.map((a) => (
            <li key={a.path} className={`m-fold group relative flex ${a.tone}`}>
              <Link href={href(locale, a.path)} className="relative flex w-full flex-col p-7 pb-8 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-gold">
                <span aria-hidden="true" lang="ar" dir="rtl" className={`arabic-title text-start text-6xl leading-none transition-transform duration-300 group-hover:-translate-y-1 ${a.mark}`}>{a.word}</span>
                <h3 className="font-display mt-8 text-3xl leading-tight">{t(a.title)}</h3>
                <p className={`mt-3 leading-relaxed ${a.sub}`}>{t(a.text)}</p>
                <span className={`mt-6 inline-flex items-center gap-2 text-sm font-semibold ${a.mark}`}><Arrow /></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Photo banner: five slides, each a doorway into one part of the site. */}
      <BannerSection locale={locale} set="home" />

      {/* A single hadith, set large, between the dense sections. */}
      <section className="khatam overflow-clip text-center text-white">
        <GeoStar spin="spin-slower" className={`${FIT_STAR} opacity-25`} />
        <figure className="relative mx-auto max-w-4xl px-5 py-24">
          <div className="m-ink"><p lang="ar" dir="rtl" className="arabic-title hadith-hero gold-shimmer text-[clamp(2.5rem,6.5vw,5rem)] leading-snug">طلب العلم فريضة على كل مسلم</p></div>
          {locale !== "ar" && <blockquote className="m-unveil mx-auto mt-6 max-w-2xl font-display text-2xl text-white/90 sm:text-3xl">{t("Seeking knowledge is an obligation upon every Muslim.")}</blockquote>}
          <figcaption className="mt-5 flex items-center justify-center gap-4 text-xs font-semibold uppercase tracking-[0.3em] text-gold">
            <span aria-hidden="true" className="m-rule-s h-px w-10 bg-gold/70" />{t("Reported by Ibn Majah")}<span aria-hidden="true" className="m-rule-e h-px w-10 bg-gold/70" />
          </figcaption>
        </figure>
      </section>

      {/* What a lesson contains, with a drawn (not real) preview of the lesson page. */}
      <section className="mx-auto grid max-w-6xl items-center gap-14 px-5 py-20 lg:grid-cols-[1fr_1.05fr]">
        <div>
          <p className={EYEBROW}>{t("Inside a lesson")}</p>
          <h2 className="m-wipe mt-2 text-4xl sm:text-5xl">{rich(t("Everything for a lesson, *on one page.*"), "text-primary")}</h2>
          <p className="mt-4 text-lg leading-relaxed text-muted">{t("Read or watch, test yourself, ask a question and keep your own notes without leaving the lesson.")}</p>
          <ul className="m-seq mt-7 space-y-3">
            {LESSON_POINTS.map((x) => (
              <li key={x} className="m-row flex gap-3 leading-relaxed text-ink/85"><span aria-hidden="true" className="mt-2.5 h-2 w-2 shrink-0 rotate-45 bg-gold" />{t(x)}</li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap items-center gap-5">
            <Button href={href(locale, "/courses")} variant="primary" size="lg">{t("All courses")}</Button>
            <Link href={href(locale, "/how-it-works")} className="text-sm font-semibold text-primary hover:underline">{t("How it works")} <Arrow /></Link>
          </div>
        </div>
        <div className="m-tilt">
          <LessonDemo labels={{ reader: t("Reader"), notes: t("Notes"), quizzes: t("Quizzes"), assignments: t("Assignments"), submit: t("Submit") }} />
        </div>
      </section>

      {courses.length > 0 && (
        <section className="border-y border-line bg-sheet/70">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="m-wipe text-4xl sm:text-5xl">{t("Courses from trusted academies")}</h2>
              <Link href={href(locale, "/courses")} className="text-sm font-semibold text-primary hover:underline">{t("All courses")} <Arrow /></Link>
            </div>
            <ul className="m-seq-3 mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {courses.map((c) => (
                <CourseCard key={c.id} href={href(locale, `/courses/${c.academy.slug}/${c.slug}`)} premium={courseIsPremium(c)} badge={courseIsPremium(c) ? t("Premium") : t("Free")}
                  title={c.title} byline={c.academy.name} meta={c.summary ?? undefined} />
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Why choose Ilm Academy: a patchwork of ten tiles of different sizes and colours, each led by large Arabic or Urdu type. */}
      <WhyChoose t={t} locale={locale} />

      {/* Why it can be trusted: a large pull-quote beside four plain statements. */}
      <section className="khatam overflow-clip text-white">
        <div className="relative mx-auto grid max-w-6xl gap-14 px-5 py-24 lg:grid-cols-[1fr_1.05fr] lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">{t("Why you can rely on it")}</p>
            <h2 className="m-focus mt-3 text-4xl sm:text-6xl">{rich(t("Trust that *you can check.*"), "gold-shimmer")}</h2>
            <blockquote className="m-unveil relative mt-8 border-s-2 border-gold ps-6 font-display text-2xl leading-snug text-white/90 sm:text-3xl">
              <span aria-hidden="true" className="absolute -top-6 start-4 font-display text-7xl leading-none text-gold/60">&ldquo;</span>
              {t("A certificate shows that you completed a course. It is not a board qualification or an ijazah, and we say so plainly.")}
            </blockquote>
            <div className="mt-8"><Button href={href(locale, "/how-it-works")} variant="outline" size="lg">{t("How it works")}</Button></div>
          </div>
          <ul className="m-seq divide-y divide-white/15 border-y border-white/15">
            {TRUST.map(([title, text], i) => (
              <li key={title} className="m-from-end flex gap-5 py-6">
                <span aria-hidden="true" className="font-display w-9 shrink-0 text-4xl leading-none text-gold">{i + 1}</span>
                <div>
                  <h3 className="font-display text-2xl">{t(title)}</h3>
                  <p className="mt-1 leading-relaxed text-white/75">{t(text)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Featured guides in an editorial layout: one large piece, two smaller. */}
      <section className="mx-auto max-w-6xl px-5 py-20">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className={EYEBROW}>{t("From the guides")}</p>
            <h2 className="m-wipe mt-2 text-4xl sm:text-5xl">{rich(t("Read this *before you begin.*"), "text-primary")}</h2>
          </div>
          <Link href={href(locale, "/guides")} className="text-sm font-semibold text-primary hover:underline">{t("All guides")} <Arrow /></Link>
        </div>
        <div className="mt-10 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
          <Link href={href(locale, `/guides/${featured[0].slug}`)} className="m-iris group khatam relative flex min-h-[22rem] flex-col justify-end overflow-hidden rounded-[14px] p-8 text-white sm:p-10">
            <GeoStar className="absolute -end-24 -top-24 h-96 w-96 opacity-35" />
            <p className="relative text-xs font-semibold uppercase tracking-[0.22em] text-gold">{t(featured[0].category)} · {t("{n} min read", { n: featured[0].minutes })}</p>
            <h3 className="font-display relative mt-3 text-4xl leading-tight sm:text-5xl">{t(featured[0].title)}</h3>
            <p className="relative mt-3 max-w-xl leading-relaxed text-white/75">{t(featured[0].dek)}</p>
            <span className="relative mt-5 text-sm font-semibold text-gold group-hover:underline">{t("Read the guide")} <Arrow /></span>
          </Link>
          <div className="m-seq flex flex-col divide-y divide-line border-y border-line">
            {featured.slice(1).map((g) => (
              <Link key={g.slug} href={href(locale, `/guides/${g.slug}`)} className="m-row group flex flex-1 flex-col justify-center py-6">
                <p className={EYEBROW}>{t(g.category)} · {t("{n} min read", { n: g.minutes })}</p>
                <h3 className="font-display mt-2 text-3xl leading-tight group-hover:underline">{t(g.title)}</h3>
                <p className="mt-2 leading-relaxed text-muted">{t(g.dek)}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <p className={EYEBROW}>{t("How it works")}</p>
        <h2 className="m-wipe mt-2 text-4xl sm:text-5xl">{t("Three steps to a certificate")}</h2>
        <ol className="m-seq-3 mt-10 grid gap-10 md:grid-cols-3">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="m-wipe relative border-t border-gold-deep/50 pt-6 before:absolute before:-top-[5px] before:start-0 before:h-2.5 before:w-2.5 before:rotate-45 before:bg-gold">
              <span aria-hidden="true" className="font-display text-8xl leading-none text-primary/20">{i + 1}</span>
              <h3 className="mt-2 text-xl font-semibold">{t(title)}</h3>
              <p className="mt-2 text-muted">{t(text)}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* For academies: a still deep-teal ground with a fine gold lattice (see .acad in globals.css). The heading and three promises on the left; on the right the drawn dashboard on a stage of its own (a second pane behind it, gold corner brackets, two notes over its corners). Nothing in the backdrop rotates, floats or loops. */}
      <section className="acad overflow-clip">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/70 to-transparent" />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-gold/40 to-transparent" />
        {/* Two columns only from 64rem: the drawn dashboard's table needs about 30rem to show full names, so on a tablet it sits under the text at a comfortable width. */}
        <div className="relative mx-auto grid max-w-6xl gap-16 px-5 py-24 lg:grid-cols-2 lg:items-center lg:gap-20 lg:py-28">
          <div className="max-w-2xl lg:max-w-none">
            <p className="flex items-center gap-4 text-xs font-semibold uppercase tracking-[0.3em] text-gold"><span aria-hidden="true" className="h-px w-12 bg-gold" />{t("For madaris and academies")}</p>
            <h2 className="m-focus mt-5 text-5xl sm:text-6xl lg:text-7xl lg:leading-[1.02]">{rich(t("Run your academy *on one platform.*"), "gold-shimmer pe-2")}</h2>
            <ul className="m-seq mt-10 flex flex-col gap-3">
              {ACADEMY_POINTS.map(([icon, text]) => (
                <li key={text} className="m-row acad-point group flex items-center gap-4 p-3 pe-5">
                  <span aria-hidden="true" className="relative grid h-12 w-12 shrink-0 place-items-center">
                    <span className="acad-gem" />
                    <svg viewBox="0 0 24 24" className="relative h-5 w-5 text-primary-dark" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
                  </span>
                  <span className="text-balance text-lg leading-snug text-white/95 sm:text-xl">{t(text)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-4">
              <Button href={href(locale, "/academy/register")} variant="gold" size="lg" className="shadow-[0_18px_40px_-14px_rgba(245,166,35,0.7)]">{t("Register your academy")} <Arrow /></Button>
              <Link href={href(locale, "/for-academies")} className="text-sm font-semibold text-gold hover:underline">{t("See what academies get")} <Arrow /></Link>
            </div>
          </div>
          <div className="acad-stage relative max-w-2xl pb-5 pe-5 sm:pb-6 sm:pe-6 lg:max-w-none">
            <div className="m-lift relative">
              <div className="acad-tilt relative">
                <span aria-hidden="true" className="acad-bracket acad-bracket--a" />
                <span aria-hidden="true" className="acad-bracket acad-bracket--b" />
                <div aria-hidden="true" className="acad-ghost" />
                <div className="relative">
              <AcademyDemo
              labels={{
                courses: t("Courses"), teachers: t("Teachers"), students: t("Students"), payments: t("Payments"),
                searchCourses: t("Search courses"), search: t("Search"), newCourse: t("New course"), inviteTeacher: t("Invite a teacher"), addStudent: t("Add a student"),
                course: t("Course"), teacher: t("Teacher"), student: t("Student"), enrolled: t("Enrolled"), progress: t("Progress"), amount: t("Amount"), status: t("Status"),
                published: t("Published"), draft: t("Draft"), active: t("Active"), pending: t("Pending"), paid: t("Paid"),
                visibleOnlyToYou: t("Visible only to your academy."),
              }}
              courses={SAMPLE_COURSES.map((c) => {
                const subject = SUBJECTS.find((s) => s.slug === c.subject)!;
                return {
                  key: c.subject,
                  tile: subject.ar.replace(/^ال/, ""),
                  name: sampleTitle(c.subject, locale),
                  subject: subjectName(subject, locale),
                  meta: `${subjectName(subject, locale)} · ${t.n(c.lessons, "{n} lesson", "{n} lessons")}`,
                  enrolled: c.enrolled,
                  live: c.live,
                };
              })}
              locale={locale}
              money={(rupees) => formatPkr(rupees * 100, locale)}
            />
                </div>
              </div>
            </div>
            <div className="m-pop absolute -bottom-3 end-0 z-10 hidden sm:block xl:-end-4">
              <AcademyNote label={t("Payment received")} locale={locale} money={(rupees) => formatPkr(rupees * 100, locale)} />
            </div>
            <div className="m-pop absolute -top-12 -start-1 z-10 hidden sm:block lg:-start-9">
              <AcademyCourseNote label={t("Published")} name={sampleTitle(SAMPLE_COURSES[0].subject, locale)} />
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <p className={EYEBROW}>{t("Pricing")}</p>
        <h2 className="m-wipe mt-2 text-4xl sm:text-5xl">{t("Simple pricing")}</h2>
        <ul className="m-seq-3 mt-10 grid gap-5 md:grid-cols-3">
          {/* All three plans share one box (same radius, padding, header row and price line) and sit on one line, so their titles, prices and buttons line up. The yearly plan stands out by colour and its gold edge, not by being shifted. */}
          <li className={`${PLAN_CARD} border-line bg-sheet`}>
            <div className={PLAN_HEAD}>
              <h3 className="text-lg font-semibold">{t("Free")}</h3>
            </div>
            <p className={PLAN_PRICE}>{formatPkr(0, locale)}</p>
            <p className="my-4 text-sm text-muted">{t("Every book and course marked Free, with an account.")}</p>
            <Button href={href(locale, "/signup")} variant="outline" className="mt-auto">{t("Create account")}</Button>
          </li>
          {plans.map((p) => {
            const best = p.duration_months === 12;
            return (
              <li key={p.id} className={`${PLAN_CARD} ${best ? "khatam gold-border border-primary-dark text-white shadow-[0_40px_80px_-30px_rgba(8,47,59,0.8)]" : "border-line bg-sheet"}`}>
                <div className={PLAN_HEAD}>
                  <h3 className="text-lg font-semibold">{p.name}</h3>
                  {best && saving !== null && <Badge tone="gold">{t("Save ~{n}%", { n: saving })}</Badge>}
                </div>
                <p className={PLAN_PRICE}>{formatPkr(p.price_paisa, locale)} <span className={`font-sans text-base ${best ? "text-white/70" : "text-muted"}`}>{periodLabel(p.duration_months, t)}</span></p>
                {p.description && <p className={`my-4 text-sm ${best ? "text-white/80" : "text-muted"}`}>{p.description}</p>}
                <Button href={href(locale, `/checkout/${p.code}`)} variant={best ? "gold" : "primary"} className="mt-auto border border-transparent">{t("Choose {name}", { name: p.name })}</Button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="border-t border-line bg-sheet/70">
        <div className="mx-auto max-w-3xl px-5 py-20">
          <h2 className="m-wipe text-4xl sm:text-5xl">{t("Questions")}</h2>
          <div className="m-seq mt-8 divide-y divide-line border-y border-line">
            {FAQ.map(([q, a]) => (
              <details key={q} className="m-unveil group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold marker:hidden">
                  {t(q)}
                  <span aria-hidden="true" className="font-display text-3xl leading-none text-gold-deep transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-muted">{t(a)}</p>
              </details>
            ))}
          </div>
          <p className="mt-6"><Link href={href(locale, "/faq")} className="text-sm font-semibold text-primary hover:underline">{t("See all questions")} <Arrow /></Link></p>
        </div>
      </section>

      <section className="khatam overflow-clip text-center text-white">
        <div className="relative mx-auto max-w-3xl px-5 py-28">
          {locale === "ar"
            ? <div className="m-ink"><p lang="ar" dir="rtl" className="arabic-title gold-shimmer text-6xl sm:text-8xl">اطلبوا العلم</p></div>
            : <div className="m-ink"><p lang="ur" dir="rtl" className="urdu gold-shimmer text-6xl sm:text-8xl">علم حاصل کریں</p></div>}
          <p className="m-unveil mt-4 text-lg text-white/80">{t("Begin today, from the Qur'an or the Aalim course. Free lessons need only an account.")}</p>
          <div className="m-unveil mt-8" style={delay(1)}><Button href={href(locale, "/signup")} variant="gold" size="lg">{t("Create free account")}</Button></div>
        </div>
      </section>

      <JsonLd data={{
        "@context": "https://schema.org", "@type": "FAQPage", inLanguage: htmlLangOf(locale),
        mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: t(q), acceptedAnswer: { "@type": "Answer", text: t(a) } })),
      }} />
    </main>
  );
}
