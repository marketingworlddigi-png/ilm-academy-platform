import Link from "next/link";
import type { CSSProperties } from "react";
import { href, htmlLangOf, isLocale } from "@/lib/i18n/config";
import { getT, msg } from "@/lib/i18n/t";
import { Arrow, rich } from "@/lib/i18n/rich";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { alternatesFor } from "@/lib/seo";
import { createPublicClient } from "@/lib/supabase/public";
import { listBoards, listLevels, listSubjectsForLevel, nameFor, splitLevelName as splitName } from "@/modules/library/queries";
import { listActivePlans, type Plan } from "@/modules/payments/queries";
import { formatPkr, periodLabel } from "@/modules/payments/format";
import { Badge, Button, Card, CourseCard } from "@/components/ui";
import { KitabPage } from "@/components/kitab-page";
import { GeoStar, SubjectMarquee } from "@/components/ornaments";
import { ContinueCard } from "@/components/continue-card";
import { JsonLd } from "@/components/json-ld";
import { courseIsPremium } from "@/modules/courses/access";
import { SUBJECTS, subjectName } from "@/content/subjects";
import { GUIDES } from "@/content/guides";
import { GLOSSARY } from "@/content/glossary";
import { FAQ_GROUPS, STAGES } from "@/content/site-pages";
import { QuickAnswer } from "@/components/quick-answer";

export const revalidate = 300;

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? { alternates: alternatesFor(locale, "/") } : {};
}

const STEPS = [
  [msg("Pick your darja"), msg("Choose the board and year you study. The library and courses follow the syllabus for that year.")],
  [msg("Learn at your pace"), msg("Watch lessons, read the book pages they point to, take the tests and keep your own notes.")],
  [msg("Finish and get certified"), msg("Complete every lesson and pass the tests to earn a certificate anyone can verify online.")],
] as const;

// The three home-only questions first, then three from the full FAQ so the page answers the most common worries.
const FAQ = [
  [msg("Which boards and darajat are covered?"), msg("The library is organised by board and level. Boards and levels appear here as soon as their syllabus has been added, so an empty darja simply means it is still being prepared.")],
  [msg("How do I pay with JazzCash or Easypaisa?"), msg("Choose a plan, send the amount to the account shown at checkout, then enter the transaction ID from the SMS and upload the receipt. We check it and activate Premium once approved.")],
  [msg("Can my madrasa use Ilm Academy?"), msg("Yes. Register your academy, and once approved you can add teachers, publish courses and run your students, separate from every other academy.")],
  ...[FAQ_GROUPS[0].items[0], FAQ_GROUPS[1].items[0], FAQ_GROUPS[2].items[2]].map((f) => [f.q, f.a] as const),
] as const;

const AUDIENCES = [
  { word: "طالب", title: msg("Madrasa students"), text: msg("Follow your own board's syllabus year by year, with the books, notes and lessons for your darja together in one place."), path: "/library", tone: "bg-primary-dark text-white", sub: "text-white/75", mark: "text-gold" },
  { word: "متعلّم", title: msg("Part-time learners"), text: msg("Study in the evening or at the weekend. Lessons are short, progress is saved, and a weekly plan fits study around work."), path: "/guides/a-weekly-timetable-for-part-time-students", tone: "bg-plum text-white", sub: "text-white/80", mark: "text-gold" },
  { word: "مبتدئ", title: msg("Adults starting again"), text: msg("Begin from the language. The subject guides start with sarf and nahw, and the study guides explain how a kitab is read."), path: "/subjects", tone: "bg-gold/40 text-ink", sub: "text-ink/75", mark: "text-vermilion" },
  { word: "مدرّس", title: msg("Teachers and madaris"), text: msg("Publish your courses, manage your students and keep your academy separate from every other."), path: "/for-academies", tone: "bg-sheet text-ink", sub: "text-muted", mark: "text-vermilion" },
] as const;

// Bento layout for the ten subjects: different sizes so the grid reads as a mosaic, not ten identical cards.
const BENTO = [
  "col-span-2 lg:col-span-6 lg:row-span-2",
  "lg:col-span-3", "lg:col-span-3", "lg:col-span-3", "lg:col-span-3",
  "lg:col-span-4", "lg:col-span-4", "lg:col-span-4",
  "lg:col-span-6", "col-span-2 lg:col-span-6",
] as const;

// One hue per tile (teal, coral, plum, blue) so the mosaic is colourful without any two neighbours matching.
const TILE_HUES = ["#0c6a7a", "#c93349", "#7b2d83", "#1b5e9b"] as const;

const TRUST = [
  [msg("Permission on record"), msg("A book is listed only when its licence or publisher permission is recorded.")],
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

const TEASER_TERMS = ["matn", "sharh", "hashiya", "sanad", "ijazah", "darja", "isnad", "fatwa"];

const EYEBROW = "text-xs font-semibold uppercase tracking-[0.22em] text-gold-deep";
const delay = (i: number) => ({ "--i": i }) as CSSProperties;

// Yearly saving against twelve monthly payments, computed from the live plan prices so it can never drift from the pricing table.
function savingPercent(plans: Plan[]): number | null {
  const monthly = plans.find((p) => p.duration_months === 1);
  const yearly = plans.find((p) => p.duration_months === 12);
  if (!monthly || !yearly) return null;
  const pct = Math.round((1 - yearly.price_paisa / (monthly.price_paisa * 12)) * 100);
  return pct > 0 ? pct : null;
}

export default async function Home({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const db = createPublicClient();
  const [boards, plans, coursesRes, courseCount, academyCount] = await Promise.all([
    listBoards(db),
    listActivePlans(db),
    db.from("courses").select("id, slug, title, summary, academies!inner(slug, name)")
      .eq("status", "published").is("deleted_at", null).order("published_at", { ascending: false }).limit(3),
    db.from("courses").select("id", { count: "exact", head: true }).eq("status", "published").is("deleted_at", null),
    db.from("academies").select("id", { count: "exact", head: true }).eq("status", "active").is("deleted_at", null),
  ]);
  const board = boards[0] ?? null;
  const levels = board ? await listLevels(db, board.id) : [];
  const subjectLists = await Promise.all(levels.map((l) => listSubjectsForLevel(db, l.id)));
  const counts = subjectLists.map((x) => x.length);
  // Popular chips: the distinct subjects that actually exist in the syllabus, in syllabus order.
  const chips = [...new Map(subjectLists.flatMap((xs, i) => xs.map((x) => [x.id, { ...x, levelSlug: levels[i].slug }] as const))).values()].slice(0, 6);
  const courses = (coursesRes.data ?? []).flatMap((c) => { const a = [c.academies].flat()[0]; return a ? [{ ...c, academy: a }] : []; });
  const saving = savingPercent(plans);
  // Real totals only: a figure that is zero is left out rather than shown as "0".
  const stats = [
    { n: boards.length, label: boards.length === 1 ? t("Board") : t("Boards") },
    { n: counts.reduce((a, b) => a + b, 0), label: t("Syllabus subjects") },
    { n: courseCount.count ?? 0, label: (courseCount.count ?? 0) === 1 ? t("Published course") : t("Published courses") },
    { n: academyCount.count ?? 0, label: (academyCount.count ?? 0) === 1 ? t("Approved academy") : t("Approved academies") },
  ].filter((x) => x.n > 0);
  const terms = GLOSSARY.flatMap((g) => g.terms);
  const teaser = TEASER_TERMS.flatMap((s) => { const x = terms.find((y) => y.slug === s); return x ? [x] : []; });
  const featured = GUIDES.slice(0, 3);

  return (
    <main>
      <section className="khatam overflow-hidden text-white">
        <GeoStar className="absolute -end-48 -top-40 h-[52rem] w-[52rem] opacity-40" />
        <GeoStar spin="spin-slower" className="absolute -bottom-72 -start-64 h-[44rem] w-[44rem] opacity-20" />
        <div className="relative mx-auto grid max-w-6xl gap-16 px-5 pb-24 pt-16 sm:pt-24 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div>
            <p className="rise flex items-center gap-4 text-xs font-semibold uppercase tracking-[0.3em] text-gold" style={delay(0)}><span aria-hidden="true" className="grow-x h-px w-14 bg-gold" />{t("Darse Nizami · Online")}</p>
            <h1 className="rise mt-6 max-w-3xl text-[clamp(3rem,7.6vw,6.25rem)]" style={delay(1)}>
              {rich(t("Your whole madrasa syllabus, *in one place.*"), "gold-shimmer pe-2")}
            </h1>
            {locale === "ur-pk" ? null : locale === "ar"
              ? <p lang="ar" dir="rtl" className="arabic-title rise mt-5 text-3xl text-gold sm:text-4xl" style={delay(2)}>الدرس النظامي، عامًا بعد عام</p>
              : <p lang="ur" dir="rtl" className="urdu rise mt-5 text-3xl text-gold sm:text-4xl" style={delay(2)}>درسِ نظامی، سال بہ سال</p>}
            <p className="rise mt-6 max-w-xl text-lg leading-relaxed text-white/75" style={delay(3)}>
              {t("Books, notes and courses from independent academies and teachers, organised by board, level and subject.")}{" "}
              {t("Every book is listed only after its distribution permission has been verified.")}
            </p>
            <form action={href(locale, "/search")} role="search" className="rise mt-7 flex max-w-xl gap-2" style={delay(4)}>
              <input name="q" type="search" aria-label={t("Search books and courses")} placeholder={t("Search a book, subject or course")}
                className="min-w-0 flex-1 rounded-[10px] border border-white/20 bg-sheet px-4 py-3 text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-gold" />
              <Button type="submit" variant="gold">{t("Search")}</Button>
            </form>
            {chips.length > 0 && (
              <div className="rise mt-4 flex flex-wrap items-center gap-2 text-sm" style={delay(5)}>
                <span className="text-white/70">{t("Popular:")}</span>
                {chips.map((c) => (
                  <Link key={c.id} href={href(locale, `/library/${board!.slug}/${c.levelSlug}/${c.slug}`)} className="rounded-full border border-white/25 px-3 py-1 text-white/90 transition-colors hover:border-gold hover:text-gold">{nameFor(c, locale)}</Link>
                ))}
              </div>
            )}
            <div className="rise mt-7 flex flex-wrap gap-3" style={delay(6)}>
              <Button href={href(locale, "/signup")} variant="gold" size="lg">{t("Start learning free")}</Button>
              <Button href={href(locale, "/library")} variant="outline" size="lg">{t("Browse the library")}</Button>
            </div>
          </div>
          <div className="space-y-8">
            <KitabPage locale={locale} />
            <ContinueCard locale={locale} signupHref={href(locale, "/signup")} libraryHref={href(locale, "/library")}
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

      <div className="mx-auto max-w-6xl px-5 pt-14"><QuickAnswer label={t("In short")}>{t("Ilm Academy is an online home for the Darse Nizami, the classical eight-year madrasa course. It lists books and notes only where distribution permission is recorded, hosts lesson-by-lesson courses from approved academies, and offers long study guides in English, Urdu and Arabic.")}</QuickAnswer></div>

      {/* Who it is for: one continuous strip of four coloured panels, not four identical cards. */}
      <section className="reveal mx-auto max-w-6xl px-5 py-20">
        <p className={EYEBROW}>{t("Who it is for")}</p>
        <h2 className="mt-2 max-w-3xl text-4xl sm:text-6xl">{rich(t("A place for *every kind of student.*"), "text-primary")}</h2>
        <ul className="mt-10 grid overflow-hidden rounded-[14px] border border-line shadow-[0_30px_60px_-40px_rgba(8,47,59,0.6)] sm:grid-cols-2 lg:grid-cols-4">
          {AUDIENCES.map((a) => (
            <li key={a.path} className={`group relative flex ${a.tone}`}>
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

      {/* The ten subjects as a mosaic of different-sized tiles. */}
      <section className="reveal border-y border-line bg-sheet/70">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className={EYEBROW}>{t("The ten sciences")}</p>
              <h2 className="mt-2 text-4xl sm:text-6xl">{rich(t("Ten subjects, *each with its own guide.*"), "text-primary")}</h2>
              <p className="mt-4 text-lg leading-relaxed text-muted">{t("Open a subject to see what it covers, the texts commonly studied and how to approach it.")}</p>
            </div>
            <Link href={href(locale, "/subjects")} className="text-sm font-semibold text-primary hover:underline">{t("Explore the subjects")} <Arrow /></Link>
          </div>
          <ul className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-12 lg:gap-4">
            {SUBJECTS.map((s, i) => {
              const big = i === 0;
              return (
                <li key={s.slug} className={BENTO[i]}>
                  <Link href={href(locale, `/subjects/${s.slug}`)}
                    style={big ? undefined : ({ "--tile": TILE_HUES[i % TILE_HUES.length] } as React.CSSProperties)}
                    className={`${big ? "khatam overflow-hidden text-white" : "tile border border-line bg-sheet"} group relative flex h-full min-h-[11rem] flex-col justify-between rounded-[12px] p-5 sm:p-6 ${big ? "lg:min-h-[23rem] lg:p-9" : ""}`}>
                    {big && <GeoStar className="absolute -end-20 -top-20 h-80 w-80 opacity-40" />}
                    <span aria-hidden="true" lang="ar" dir="rtl" className={`arabic-title relative text-start leading-none ${big ? "gold-shimmer text-[clamp(5rem,9vw,8rem)]" : "tile-gold tile-glyph text-5xl sm:text-6xl"}`}>{s.ar}</span>
                    <span className="relative mt-6 block">
                      <span className={`font-display block ${big ? "text-4xl" : "tile-ink text-2xl"}`}>{subjectName(s, locale)}</span>
                      <span className={`mt-1 block text-sm leading-relaxed ${big ? "max-w-md text-white/75" : "tile-muted text-muted"}`}>{t(s.field)}</span>
                      <span className={`mt-3 hidden text-xs font-semibold uppercase tracking-[0.18em] sm:block ${big ? "text-gold" : "tile-gold text-gold-deep"}`}>{t(s.stage)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* A single hadith, set large, between the dense sections. */}
      <section className="khatam reveal overflow-hidden text-center text-white">
        <GeoStar spin="spin-slower" className="absolute left-1/2 top-1/2 h-[40rem] w-[40rem] -translate-x-1/2 -translate-y-1/2 opacity-25" />
        <figure className="relative mx-auto max-w-4xl px-5 py-24">
          <p lang="ar" dir="rtl" className="arabic-title gold-shimmer text-[clamp(2.5rem,6.5vw,5rem)] leading-snug">طلب العلم فريضة على كل مسلم</p>
          {locale !== "ar" && <blockquote className="mx-auto mt-6 max-w-2xl font-display text-2xl text-white/90 sm:text-3xl">{t("Seeking knowledge is an obligation upon every Muslim.")}</blockquote>}
          <figcaption className="mt-5 flex items-center justify-center gap-4 text-xs font-semibold uppercase tracking-[0.3em] text-gold">
            <span aria-hidden="true" className="h-px w-10 bg-gold/70" />{t("Reported by Ibn Majah")}<span aria-hidden="true" className="h-px w-10 bg-gold/70" />
          </figcaption>
        </figure>
      </section>

      {levels.length > 0 && board && (
        <section className="reveal mx-auto max-w-6xl px-5 py-20">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className={EYEBROW}>{nameFor(board, locale)}</p>
              <h2 className="mt-2 text-4xl sm:text-6xl">{rich(t("Start from your *darja*"), "text-primary")}</h2>
            </div>
            <Link href={href(locale, "/library")} className="text-sm font-semibold text-primary hover:underline">{t("Full library")} <Arrow /></Link>
          </div>
          <div className="ornament mt-6"><span /></div>
          <ol className="mt-8 grid gap-x-16 md:grid-cols-2">
            {levels.slice(0, 8).map((l, i) => {
              const n = splitName(l.name_en);
              return (
                <li key={l.id} className="border-b border-line/80">
                  <Link href={href(locale, `/library/${board.slug}/${l.slug}`)} className="group relative flex items-end gap-3 py-5 transition-[padding] duration-200 hover:ps-3 focus-visible:outline-2 focus-visible:outline-primary">
                    <span aria-hidden="true" className="absolute inset-y-3 start-0 w-0.5 origin-center scale-y-0 bg-gold transition-transform duration-200 group-hover:scale-y-100" />
                    <span aria-hidden="true" className="font-display w-10 shrink-0 text-4xl leading-none text-vermilion">{i + 1}</span>
                    <span className="min-w-0">
                      <span className="block whitespace-nowrap text-lg font-semibold leading-tight text-ink">{n.latin.split("(")[0].trim()}</span>
                      <span className="block text-xs text-muted">{n.latin.includes("(") ? `${n.latin.slice(n.latin.indexOf("(")).replace(/[()]/g, "")} · ` : ""}{n.equiv ? `${n.equiv} · ` : ""}{counts[i] > 0 ? t.n(counts[i], "{n} subject", "{n} subjects") : t("Syllabus coming soon")}</span>
                    </span>
                    <span aria-hidden="true" className="leader" />
                    {l.name_ur && <span lang="ur" dir="rtl" className="urdu shrink-0 whitespace-nowrap text-2xl font-bold text-primary-dark">{l.name_ur.split("(")[0].trim()}</span>}
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* The four stages of the eight years: a sticky introduction beside a stacked list. */}
      <section className="reveal border-y border-line bg-sheet/70">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 lg:grid-cols-[22rem_1fr]">
          <div className="lg:sticky lg:top-32 lg:self-start">
            <p className={EYEBROW}>{t("The eight years")}</p>
            <h2 className="mt-2 text-4xl sm:text-5xl">{rich(t("Four stages, *one journey.*"), "text-primary")}</h2>
            <p className="mt-4 leading-relaxed text-muted">{t("The course moves from the language to the tools of reasoning, then to the sources, then to the great texts. Each stage ends with something you can do.")}</p>
            <Link href={href(locale, "/darse-nizami")} className="mt-6 inline-block text-sm font-semibold text-primary hover:underline">{t("Read the course roadmap")} <Arrow /></Link>
          </div>
          <ol className="relative">
            <span aria-hidden="true" className="absolute inset-y-4 start-[1.65rem] w-px bg-gradient-to-b from-gold via-gold-deep/50 to-transparent" />
            {STAGES.map((s) => (
              <li key={s.n} className="relative flex gap-6 pb-12 last:pb-0">
                <span aria-hidden="true" className="font-display relative z-10 grid h-[3.3rem] w-[3.3rem] shrink-0 place-items-center rounded-full border border-gold bg-primary-dark text-xl text-gold shadow-[0_0_0_6px_var(--surface)]">{s.n}</span>
                <div className="min-w-0 pt-1">
                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <p className={EYEBROW}>{t(s.years)}</p>
                    {locale === "en-pk" && <span lang="ur" dir="rtl" className="urdu text-2xl font-bold text-primary-dark">{s.ur}</span>}
                  </div>
                  <h3 className="font-display mt-1 text-3xl">{t(s.title)}</h3>
                  <p className="mt-2 max-w-xl leading-relaxed text-muted">{t(s.summary)}</p>
                  <p className="mt-4 max-w-xl border-s-2 border-gold ps-4 text-sm leading-relaxed text-ink/85"><span className="block text-xs font-semibold uppercase tracking-[0.18em] text-gold-deep">{t("By the end of the stage")}</span>{t(s.milestone)}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {levels.length > 1 && (
        <section className="khatam reveal overflow-hidden text-white">
          <GeoStar spin="spin-slower" className="absolute -end-32 top-1/2 h-[34rem] w-[34rem] -translate-y-1/2 opacity-25" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-5 py-24 md:grid-cols-[auto_1fr] md:gap-16">
            <p aria-hidden="true" className="gold-shimmer font-display text-[clamp(9rem,22vw,17rem)] leading-[0.8]">{levels.length}</p>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">{t("The path")}</p>
              <h2 className="mt-3 max-w-xl text-4xl sm:text-6xl"><span className="sr-only">{levels.length} </span>{rich(t("darajat, one syllabus, *every book in its place.*"), "text-gold")}</h2>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/75">{t("Follow the course of study year by year, from the first year to Daura-e-Hadith. Each darja lists its subjects, and each subject its books.")}</p>
              <div className="mt-8"><Button href={href(locale, "/library")} variant="gold" size="lg">{t("Explore the library")}</Button></div>
            </div>
          </div>
        </section>
      )}

      {/* What a lesson contains, with a drawn (not real) preview of the lesson page. */}
      <section className="reveal mx-auto grid max-w-6xl items-center gap-14 px-5 py-20 lg:grid-cols-[1fr_1.05fr]">
        <div>
          <p className={EYEBROW}>{t("Inside a lesson")}</p>
          <h2 className="mt-2 text-4xl sm:text-5xl">{rich(t("Everything for a lesson, *on one page.*"), "text-primary")}</h2>
          <p className="mt-4 text-lg leading-relaxed text-muted">{t("Read or watch, test yourself, ask a question and keep your own notes without leaving the lesson.")}</p>
          <ul className="mt-7 space-y-3">
            {LESSON_POINTS.map((x) => (
              <li key={x} className="flex gap-3 leading-relaxed text-ink/85"><span aria-hidden="true" className="mt-2.5 h-2 w-2 shrink-0 rotate-45 bg-gold" />{t(x)}</li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap items-center gap-5">
            <Button href={href(locale, "/courses")} variant="primary" size="lg">{t("All courses")}</Button>
            <Link href={href(locale, "/how-it-works")} className="text-sm font-semibold text-primary hover:underline">{t("How it works")} <Arrow /></Link>
          </div>
        </div>
        <div aria-hidden="true" className="float-y-b relative rounded-[14px] bg-sheet p-4 shadow-[0_50px_90px_-40px_rgba(8,47,59,0.75)] ring-1 ring-gold-deep/30">
          <div className="flex gap-1.5 border-b border-line pb-3">
            <span className="h-2.5 w-2.5 rounded-full bg-vermilion/70" /><span className="h-2.5 w-2.5 rounded-full bg-gold" /><span className="h-2.5 w-2.5 rounded-full bg-primary/70" />
            <span className="ms-3 h-2.5 w-40 rounded-full bg-ink/10" />
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-[1.35fr_1fr]">
            <div className="rounded-[10px] border border-line bg-paper-2/60 p-5">
              <p lang="ar" dir="rtl" className="arabic-title text-center text-3xl text-primary-dark">بسم الله الرحمن الرحيم</p>
              <div className="ornament mx-auto my-3 max-w-[10rem]"><span /></div>
              <div className="space-y-2.5">
                {["w-full", "w-11/12", "w-full", "w-4/5", "w-full", "w-2/3"].map((w, i) => <span key={i} className={`block h-2 rounded-full bg-ink/12 ${w}`} style={{ marginInlineStart: i % 3 === 0 ? 0 : "auto" }} />)}
              </div>
            </div>
            <div className="flex flex-col gap-2 text-xs font-semibold">
              {[t("Reader"), t("Notes"), t("Quizzes"), t("Assignments")].map((label, i) => (
                <span key={label} className={`rounded-[8px] border px-3 py-2.5 ${i === 0 ? "border-primary bg-primary text-white" : "border-line bg-sheet text-muted"}`}>{label}</span>
              ))}
              <div className="mt-auto rounded-[8px] bg-gold/30 p-3">
                <span className="block h-2 w-3/4 rounded-full bg-ink/25" />
                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-ink/10"><span className="grow-x block h-full w-3/5 rounded-full bg-primary" /></span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {courses.length > 0 && (
        <section className="reveal border-y border-line bg-sheet/70">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="text-4xl sm:text-5xl">{t("Courses from trusted academies")}</h2>
              <Link href={href(locale, "/courses")} className="text-sm font-semibold text-primary hover:underline">{t("All courses")} <Arrow /></Link>
            </div>
            <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {courses.map((c) => (
                <CourseCard key={c.id} href={href(locale, `/courses/${c.academy.slug}/${c.slug}`)} premium={courseIsPremium(c)} badge={courseIsPremium(c) ? t("Premium") : t("Free")}
                  title={c.title} byline={c.academy.name} meta={c.summary ?? undefined} />
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Why it can be trusted: a large pull-quote beside four plain statements. */}
      <section className="khatam reveal overflow-hidden text-white">
        <GeoStar className="absolute -start-40 top-1/2 h-[40rem] w-[40rem] -translate-y-1/2 opacity-20" />
        <div className="relative mx-auto grid max-w-6xl gap-14 px-5 py-24 lg:grid-cols-[1fr_1.05fr] lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">{t("Why you can rely on it")}</p>
            <h2 className="mt-3 text-4xl sm:text-6xl">{rich(t("Built on *verified permission.*"), "gold-shimmer")}</h2>
            <blockquote className="relative mt-8 border-s-2 border-gold ps-6 font-display text-2xl leading-snug text-white/90 sm:text-3xl">
              <span aria-hidden="true" className="absolute -top-6 start-4 font-display text-7xl leading-none text-gold/60">&ldquo;</span>
              {t("We would rather list fewer books than include one we cannot show the permission for.")}
            </blockquote>
            <div className="mt-8"><Button href={href(locale, "/copyright")} variant="outline" size="lg">{t("Copyright and permissions")}</Button></div>
          </div>
          <ul className="divide-y divide-white/15 border-y border-white/15">
            {TRUST.map(([title, text], i) => (
              <li key={title} className="flex gap-5 py-6">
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
      <section className="reveal mx-auto max-w-6xl px-5 py-20">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className={EYEBROW}>{t("From the guides")}</p>
            <h2 className="mt-2 text-4xl sm:text-5xl">{rich(t("Read this *before you begin.*"), "text-primary")}</h2>
          </div>
          <Link href={href(locale, "/guides")} className="text-sm font-semibold text-primary hover:underline">{t("All guides")} <Arrow /></Link>
        </div>
        <div className="mt-10 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
          <Link href={href(locale, `/guides/${featured[0].slug}`)} className="group khatam relative flex min-h-[22rem] flex-col justify-end overflow-hidden rounded-[14px] p-8 text-white sm:p-10">
            <GeoStar className="absolute -end-24 -top-24 h-96 w-96 opacity-35" />
            <p className="relative text-xs font-semibold uppercase tracking-[0.22em] text-gold">{t(featured[0].category)} · {t("{n} min read", { n: featured[0].minutes })}</p>
            <h3 className="font-display relative mt-3 text-4xl leading-tight sm:text-5xl">{t(featured[0].title)}</h3>
            <p className="relative mt-3 max-w-xl leading-relaxed text-white/75">{t(featured[0].dek)}</p>
            <span className="relative mt-5 text-sm font-semibold text-gold group-hover:underline">{t("Read the guide")} <Arrow /></span>
          </Link>
          <div className="flex flex-col divide-y divide-line border-y border-line">
            {featured.slice(1).map((g) => (
              <Link key={g.slug} href={href(locale, `/guides/${g.slug}`)} className="group flex flex-1 flex-col justify-center py-6">
                <p className={EYEBROW}>{t(g.category)} · {t("{n} min read", { n: g.minutes })}</p>
                <h3 className="font-display mt-2 text-3xl leading-tight group-hover:underline">{t(g.title)}</h3>
                <p className="mt-2 leading-relaxed text-muted">{t(g.dek)}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Glossary teaser: Arabic terms set large, each linking to its entry. */}
      <section className="reveal border-y border-line bg-paper-2/60">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <p className={EYEBROW}>{t("Glossary")}</p>
            <h2 className="mt-2 text-4xl sm:text-5xl">{rich(t("Words every student *meets early.*"), "text-primary")}</h2>
            <p className="mt-4 leading-relaxed text-muted">{t("A short glossary explains the terms used in the madrasa, from matn and sharh to ijazah and taqlid.")}</p>
            <div className="mt-6"><Button href={href(locale, "/glossary")} variant="primary">{t("Open the glossary")}</Button></div>
          </div>
          <ul className="flex flex-wrap items-baseline gap-x-8 gap-y-3" lang="ar" dir="rtl">
            {teaser.map((x, i) => (
              <li key={x.slug}>
                <Link href={href(locale, `/glossary#${x.slug}`)} className={`arabic-title text-primary-dark transition-colors hover:text-vermilion ${i % 3 === 0 ? "text-6xl" : i % 3 === 1 ? "text-4xl" : "text-5xl"}`}>{x.ar}</Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="reveal mx-auto max-w-6xl px-5 py-20">
        <p className={EYEBROW}>{t("How it works")}</p>
        <h2 className="mt-2 text-4xl sm:text-5xl">{t("Three steps to a certificate")}</h2>
        <ol className="mt-10 grid gap-10 md:grid-cols-3">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="relative border-t border-gold-deep/50 pt-6 before:absolute before:-top-[5px] before:start-0 before:h-2.5 before:w-2.5 before:rotate-45 before:bg-gold">
              <span aria-hidden="true" className="font-display text-8xl leading-none text-primary/20">{i + 1}</span>
              <h3 className="mt-2 text-xl font-semibold">{t(title)}</h3>
              <p className="mt-2 text-muted">{t(text)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="khatam reveal overflow-hidden text-white">
        <GeoStar className="absolute -start-40 top-1/2 h-[40rem] w-[40rem] -translate-y-1/2 opacity-25" />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-5 py-24 md:grid-cols-2 md:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold">{t("For madaris and academies")}</p>
            <h2 className="mt-3 text-4xl sm:text-5xl">{t("Run your academy on one platform")}</h2>
            <ul className="mt-6 space-y-2 text-white/85">
              <li>{t("Your own courses, lessons and teachers")}</li>
              <li>{t("Students and progress kept separate from every other academy")}</li>
              <li>{t("Books and notes with recorded distribution permission")}</li>
            </ul>
            <div className="mt-8"><Button href={href(locale, "/academy/register")} variant="gold" size="lg">{t("Register your academy")}</Button></div>
          </div>
          <div aria-hidden="true" className="float-y rounded-[10px] bg-sheet p-5 text-ink shadow-[0_40px_80px_-30px_rgba(0,0,0,0.7)] ring-1 ring-gold/40">
            <div className="flex flex-wrap gap-2 border-b border-line pb-3 text-xs font-semibold">
              {[t("Courses"), t("Teachers"), t("Students"), t("Payments")].map((label, i) => (
                <span key={i} className={`rounded-full px-3 py-1 ${i === 0 ? "bg-primary text-white" : "text-muted"}`}>{label}</span>
              ))}
            </div>
            <div className="mt-4 space-y-3">
              {["w-3/4", "w-full", "w-5/6", "w-2/3"].map((w, i) => (
                <div key={i} className="flex items-center gap-3">
                  <span className="h-8 w-8 shrink-0 rounded-[6px] bg-gold/50" />
                  <span className={`grow-x h-3 rounded-full bg-ink/10 ${w}`} style={{ animationDelay: `${0.4 + i * 0.15}s` }} />
                  <span className="ms-auto h-3 w-10 shrink-0 rounded-full bg-primary/20" />
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-muted">{t("Visible only to your academy.")}</p>
          </div>
        </div>
      </section>

      <section className="reveal mx-auto max-w-6xl px-5 py-20">
        <p className={EYEBROW}>{t("Pricing")}</p>
        <h2 className="mt-2 text-4xl sm:text-5xl">{t("Simple pricing")}</h2>
        <ul className="mt-10 grid gap-5 md:grid-cols-3">
          <Card as="li" className="flex flex-col p-6">
            <h3 className="text-lg font-semibold">{t("Free")}</h3>
            <p className="font-display mt-3 text-5xl">{formatPkr(0, locale)}</p>
            <p className="my-4 text-sm text-muted">{t("Every book and course marked Free, with an account.")}</p>
            <Button href={href(locale, "/signup")} variant="outline" className="mt-auto">{t("Create account")}</Button>
          </Card>
          {plans.map((p) => {
            const best = p.duration_months === 12;
            return (
              <li key={p.id} className={`relative flex flex-col rounded-[10px] border p-7 ${best ? "khatam gold-border border-primary-dark text-white shadow-[0_40px_80px_-30px_rgba(8,47,59,0.8)] md:-translate-y-3" : "border-line bg-sheet"}`}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-semibold">{p.name}</h3>
                  {best && saving !== null && <Badge tone="gold">{t("Save ~{n}%", { n: saving })}</Badge>}
                </div>
                <p className="font-display mt-3 text-5xl">{formatPkr(p.price_paisa, locale)} <span className={`font-sans text-base ${best ? "text-white/70" : "text-muted"}`}>{periodLabel(p.duration_months, t)}</span></p>
                {p.description && <p className={`my-4 text-sm ${best ? "text-white/80" : "text-muted"}`}>{p.description}</p>}
                <Button href={href(locale, `/checkout/${p.code}`)} variant={best ? "gold" : "primary"} className="mt-auto">{t("Choose {name}", { name: p.name })}</Button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="reveal border-t border-line bg-sheet/70">
        <div className="mx-auto max-w-3xl px-5 py-20">
          <h2 className="text-4xl sm:text-5xl">{t("Questions")}</h2>
          <div className="mt-8 divide-y divide-line border-y border-line">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group py-5">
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

      <section className="khatam overflow-hidden text-center text-white">
        <GeoStar className="absolute left-1/2 top-1/2 h-[46rem] w-[46rem] -translate-x-1/2 -translate-y-1/2 opacity-30" />
        <div className="relative mx-auto max-w-3xl px-5 py-28">
          {locale === "ar"
            ? <p lang="ar" dir="rtl" className="arabic-title gold-shimmer text-6xl sm:text-8xl">اطلبوا العلم</p>
            : <p lang="ur" dir="rtl" className="urdu gold-shimmer text-6xl sm:text-8xl">علم حاصل کریں</p>}
          <p className="mt-4 text-lg text-white/80">{t("Begin with your darja today. Free lessons need only an account.")}</p>
          <div className="mt-8"><Button href={href(locale, "/signup")} variant="gold" size="lg">{t("Start learning free")}</Button></div>
        </div>
      </section>

      <JsonLd data={{
        "@context": "https://schema.org", "@type": "FAQPage", inLanguage: htmlLangOf(locale),
        mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: t(q), acceptedAnswer: { "@type": "Answer", text: t(a) } })),
      }} />
    </main>
  );
}
