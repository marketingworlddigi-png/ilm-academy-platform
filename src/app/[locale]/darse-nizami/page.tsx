import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { Arrow, rich } from "@/lib/i18n/rich";
import { msg } from "@/lib/i18n/format";
import { alternatesFor } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site";
import { STAGES, FAQ_GROUPS } from "@/content/site-pages";
import { subjectBySlug } from "@/content/subjects";
import { PageHero, SectionHead } from "@/components/page-hero";
import { CtaBand } from "@/components/cta-band";
import { SubjectMosaic } from "@/components/subject-mosaic";
import { PathBand } from "@/components/path-band";
import { createPublicClient } from "@/lib/supabase/public";
import { listBoards, listLevels } from "@/modules/library/queries";
import { JsonLd } from "@/components/json-ld";
import { QuickAnswer } from "@/components/quick-answer";
import { ProgramCard } from "@/components/program-card";
import { programBySlug } from "@/content/programs";

export async function generateMetadata({ params }: PageProps<"/[locale]/darse-nizami">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getT(locale);
  return {
    title: t("The Darse Nizami: the eight-year course, year by year"),
    description: t("What the Darse Nizami is, where it comes from, how the eight years are arranged and what a student can do at the end of each stage."),
    alternates: alternatesFor(locale, "/darse-nizami"),
  };
}

const ORIGINS: Array<[string, string]> = [
  [msg("The name"), msg("The course takes its name from Mulla Nizam al-Din (d. 1748) of Lucknow, who arranged a graded curriculum at the Farangi Mahal. The word darse means a lesson or course; nizami refers to him.")],
  [msg("The idea"), msg("The curriculum puts the tools first. Language, logic and method are taught early so that the student can later read the sources of law, hadith and tafsir directly, in Arabic, with the classical commentaries.")],
  [msg("The reach"), msg("It is taught in madrasas across Pakistan, India, Bangladesh and the diaspora. Boards differ in their exact books, but the shape of the course is shared.")],
];

export default async function DarseNizamiPage({ params }: PageProps<"/[locale]/darse-nizami">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const faq = FAQ_GROUPS.find((g) => g.id === "syllabus")!.items;
  // The number of darajat comes from the library itself (the first published board), so the figure in "The path" band is never made up.
  // If the library has no board yet, or only one year, the band is left out.
  const db = createPublicClient();
  const board = (await listBoards(db))[0] ?? null;
  const darajat = board ? (await listLevels(db, board.id)).length : 0;
  return (
    <main>
      <PageHero
        crumbs={[{ label: t("Home"), path: href(locale) }, { label: t("Darse Nizami"), path: href(locale, "/darse-nizami") }]}
        eyebrow={t("The course")} native="درسِ نظامی"
        title={rich(t("Eight years, *four stages.*"), "gold-shimmer pe-2")}
        blurb={t("An overview of the classical madrasa course: where it comes from, how it is arranged, and what you can do at the end of each stage.")}
      />

      <div className="mx-auto max-w-6xl px-5 pt-14"><QuickAnswer label={t("In short")}>{t("The Darse Nizami is the classical eight-year madrasa curriculum, named after Mulla Nizam al-Din of Lucknow (d. 1748). It teaches the tools first, which are Arabic grammar, logic and fiqh, so that a student can later read hadith and tafsir in the original.")}</QuickAnswer></div>

      <div className="mx-auto max-w-6xl px-5 py-16">
        <SectionHead eyebrow={t("Origins")} title={rich(t("A course built *tools first*"), "text-primary")} />
        <dl className="mt-12 grid gap-px overflow-hidden rounded-[10px] border border-line bg-line md:grid-cols-3">
          {ORIGINS.map(([k, d]) => (
            <div key={k} className="bg-sheet p-7">
              <dt className="font-display text-3xl">{t(k)}</dt>
              <dd className="mt-3 leading-relaxed text-ink/80">{t(d)}</dd>
            </div>
          ))}
        </dl>
      </div>

      <section className="khatam relative text-white">
        <div className="relative mx-auto max-w-6xl px-5 py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">{t("The roadmap")}</p>
          <h2 className="mt-3 max-w-3xl text-4xl sm:text-6xl">{rich(t("From the alphabet of grammar to *the great collections*"), "gold-shimmer")}</h2>
          <p className="mt-5 max-w-2xl text-lg text-white/75">{t("The stages below describe the usual shape of the eight years. Individual boards move books between years, so read this as a map, not a timetable.")}</p>
          <ol className="mt-14 space-y-0">
            {STAGES.map((st) => (
              <li key={st.n} className="grid gap-x-10 gap-y-4 border-t border-white/15 py-10 md:grid-cols-[9rem_1fr_1fr]">
                <div>
                  <span aria-hidden="true" className="gold-shimmer font-display text-7xl leading-none">{st.n}</span>
                  <p className="mt-2 text-xs font-semibold uppercase tracking-[0.2em] text-gold">{t(st.years)}</p>
                </div>
                <div>
                  {locale === "en-pk" && <p lang="ur" dir="rtl" className="urdu w-fit text-2xl font-bold text-gold">{st.ur}</p>}
                  <h3 className="font-display text-3xl sm:text-4xl">{t(st.title)}</h3>
                  <p className="mt-3 leading-relaxed text-white/75">{t(st.summary)}</p>
                  <ul className="mt-5 flex flex-wrap gap-2">
                    {st.subjects.map((sl) => { const sub = subjectBySlug(sl)!; return (
                      <li key={sl}><Link href={href(locale, `/subjects/${sl}`)} className="inline-flex items-baseline gap-2 rounded-full border border-gold/40 px-3.5 py-1 text-sm transition-colors hover:border-gold hover:bg-gold/10">
                        <span lang="ar" dir="rtl" className="arabic-title text-lg text-gold">{sub.ar}</span>{locale === "en-pk" ? sub.en : locale === "ur-pk" ? <span lang="ur">{sub.ur}</span> : null}</Link></li>
                    ); })}
                  </ul>
                </div>
                <div className="md:border-s md:border-white/15 md:ps-10">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">{t("In this stage")}</p>
                  <ul className="mt-3 space-y-2 text-white/80">
                    {st.focus.map((f) => <li key={f} className="flex gap-3"><span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rotate-45 bg-gold" />{t(f)}</li>)}
                  </ul>
                  <p className="font-display mt-6 text-xl leading-snug text-gold">{t(st.milestone)}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* The same ten-subject mosaic as the home page, right after the roadmap that names them stage by stage. */}
      <SubjectMosaic locale={locale} />

      <div className="mx-auto max-w-6xl px-5 py-16">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <SectionHead eyebrow={t("Your darja")} title={rich(t("How this site *maps to it*"), "text-primary")} />
            <div className="prose-ilm mt-6">
              <p>{t("The library arranges the course by board, then by darja, then by subject. For a board such as Kanz-ul-Madaris the years are numbered from Darja Oola to Darja Sabia (Mauqoof Alaih), with the equivalents in school terms shown beside each.")}</p>
              <p>{t("Each darja page lists its subjects. Each subject page lists the books and notes filed under it, and each book shows whether it is free, academy-only or Premium. A darja with no content yet is marked rather than hidden, so you can see the whole course and what is still to come.")}</p>
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={href(locale, "/library")} className="inline-flex items-center rounded-[6px] bg-primary px-6 py-3 font-semibold text-white transition-colors hover:bg-primary-dark">{t("Open the library")}</Link>
              <Link href={href(locale, "/subjects")} className="inline-flex items-center rounded-[6px] border border-line bg-sheet px-6 py-3 font-semibold transition-colors hover:border-primary hover:text-primary">{t("The ten subjects")}</Link>
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold-deep">{t("Common questions")}</p>
            <div className="mt-4 divide-y divide-line border-y border-line">
              {faq.map((f) => (
                <details key={f.q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                    {t(f.q)}<span aria-hidden="true" className="relative h-4 w-4 shrink-0 before:absolute before:inset-x-0 before:top-1/2 before:h-0.5 before:-translate-y-1/2 before:bg-gold-deep after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:bg-gold-deep after:transition-transform group-open:after:scale-y-0" />
                  </summary>
                  <p className="mt-3 leading-relaxed text-muted">{t(f.a)}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* The path: how many years the library lays the course out in, beside rotating photographs of madrasas and manuscripts. */}
      {darajat > 1 && <PathBand locale={locale} darajat={darajat} />}

      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
            <SectionHead eyebrow={t("Course topics")} title={rich(t("Study the Darse Nizami *with a teacher.*"), "text-primary")}
              lead={t("Academies teach it as a classroom programme, with a shorter bridge course for students who are just starting.")} />
            <Link href={href(locale, "/programs")} className="text-sm font-semibold text-primary hover:underline">{t("See all course topics")} <Arrow /></Link>
          </div>
          <ul className="mt-10 grid gap-5 md:grid-cols-3">
            {(["aalim", "pre-aalim", "arabic-for-the-quran"] as const).flatMap((s) => { const p = programBySlug(s); return p ? [<li key={s}><ProgramCard p={p} locale={locale} /></li>] : []; })}
          </ul>
        </div>
      </section>

      <CtaBand eyebrow={t("Begin")} title={rich(t("Know where you are *in the course.*"), "gold-shimmer")}
        text={t("Find your darja, see its subjects and open the books filed under each.")}
        primary={{ label: t("Browse the library"), href: href(locale, "/library") }} secondary={{ label: t("Study guides"), href: href(locale, "/guides") }} />

      <JsonLd data={{
        "@context": "https://schema.org", "@type": "Course", name: "Darse Nizami", description: t("The eight-year classical madrasa course of Islamic sciences."),
        url: absoluteUrl(href(locale, "/darse-nizami")), provider: { "@type": "Organization", name: "Ilm Academy" },
      }} />
    </main>
  );
}
