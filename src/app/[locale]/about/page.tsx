import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { rich } from "@/lib/i18n/rich";
import { msg } from "@/lib/i18n/format";
import { alternatesFor } from "@/lib/seo";
import { PageHero, SectionHead } from "@/components/page-hero";
import { CtaBand } from "@/components/cta-band";
import { GeoStar } from "@/components/ornaments";
import { JsonLd } from "@/components/json-ld";
import { webPageLd } from "@/lib/schema";
import { QuickAnswer } from "@/components/quick-answer";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { AboutPage as AcademyAbout } from "@/components/academy-site/pages/info";
import { ABOUT as ACADEMY_ABOUT } from "@/content/academy/policies";

export async function generateMetadata({ params }: PageProps<"/[locale]/about">): Promise<Metadata> {
  if (isAcademyMode()) return academyMeta({ path: "/about", title: ACADEMY_ABOUT.seoTitle, description: ACADEMY_ABOUT.description });
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getT(locale);
  return {
    title: t("About Ilm Academy: Islamic courses, taught online"),
    description: t("Why Ilm Academy exists, what it offers across the Islamic sciences, and the principles behind its courses and library."),
    alternates: alternatesFor(locale, "/about"),
  };
}

const PRINCIPLES: Array<{ t: string; d: string }> = [
  { t: msg("Every level, one place"), d: msg("From a child's first Qur'an lesson to the final year of the Darse Nizami, a learner can find a course at their level and see where it leads next.") },
  { t: msg("The syllabus, not a substitute"), d: msg("We arrange the course the way boards and madrasas arrange it, year by year, so that online study sits beside the classroom instead of replacing it.") },
  { t: msg("Teachers, named"), d: msg("Courses belong to academies and teachers who are identified, reviewed and approved. Learning from a named teacher is part of how this tradition has always worked.") },
  { t: msg("Plain about what we are"), d: msg("A completion certificate records a course completed. It is not a board qualification or an ijazah, and we say so wherever it matters.") },
];

const PARTS: Array<{ t: string; ur: string; d: string; link: string; label: string }> = [
  { t: msg("The Library"), ur: "کتب خانہ", d: msg("Books and notes filed by board, darja and subject, each showing its access level."), link: "/library", label: msg("Open the library") },
  { t: msg("The Courses"), ur: "دورے", d: msg("Lesson-by-lesson courses from approved academies, with notes, quizzes, assignments and a place to ask questions."), link: "/courses", label: msg("Browse courses") },
  { t: msg("The Guides"), ur: "رہنمائی", d: msg("Long-form guidance on the subjects and on how to study them: how to read a kitab, how to memorise, how to choose a course."), link: "/guides", label: msg("Read the guides") },
];

export default async function AboutPage({ params }: PageProps<"/[locale]/about">) {
  if (isAcademyMode()) return <AcademyAbout />;
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  return (
    <main>
      <JsonLd data={webPageLd({ locale, path: "/about", type: "AboutPage", name: t("About Ilm Academy: Islamic courses, taught online"), description: t("Why Ilm Academy exists, what it offers across the Islamic sciences, and the principles behind its courses and library.") })} />
      <PageHero
        crumbs={[{ label: t("Home"), path: href(locale) }, { label: t("About"), path: href(locale, "/about") }]}
        eyebrow={t("About us")} native="ہمارا مقصد"
        title={rich(t("Islamic learning, *made reachable.*"), "gold-shimmer pe-2")}
        blurb={t("Ilm Academy brings Islamic courses into one organised place: the Qur'an and Arabic, the Islamic sciences and the full Darse Nizami, with the books and the teachers, arranged the way a student actually moves through them.")}
      />

      <div className="mx-auto max-w-6xl px-5 pt-14"><QuickAnswer label={t("In short")}>{t("Ilm Academy is an online platform for Islamic courses. It hosts courses in Qur'an and Tajweed, Arabic, hadith, fiqh, tafsir and the Darse Nizami taught by approved academies and teachers, keeps a library of books and notes, and offers study guides. A certificate shows that a course was completed. It is not a board qualification or an ijazah.")}</QuickAnswer></div>

      <div className="mx-auto max-w-6xl px-5 py-16">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.3fr]">
          <SectionHead eyebrow={t("Why we exist")} title={rich(t("A good course is easy to find in a madrasa, *hard to find online*"), "text-primary")} />
          <div className="prose-ilm !mt-0">
            <p className="dropcap text-xl">{t("A student who wants to study the Qur'an, Arabic or the Islamic sciences usually has two options: enrol in a madrasa or class nearby, or piece together videos, scans and PDFs from many places. The first is not possible for everyone. The second leaves the student without an order to follow, without any assurance about the books, and without a teacher to ask.")}</p>
            <p>{t("Ilm Academy tries to close that gap. It groups courses by topic and level, arranges the Darse Nizami year by year, files each book under the subject and darja where it is read, and gives academies and teachers a place to teach lesson by lesson.")}</p>
            <p>{t("It is a marketplace in the plain sense that several academies can teach here, and a library in the sense that the books are kept in one order. It is not a replacement for a teacher; it is a way to find and study with one.")}</p>
          </div>
        </div>
      </div>

      <section className="khatam relative overflow-hidden text-white">
        <GeoStar className="absolute -end-32 -top-24 h-[30rem] w-[30rem] opacity-40" />
        <div className="relative mx-auto max-w-6xl px-5 py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">{t("Our principles")}</p>
          <h2 className="mt-3 max-w-2xl text-4xl sm:text-5xl">{rich(t("Four commitments we *hold ourselves to*"), "gold-shimmer")}</h2>
          <ol className="mt-12 grid gap-x-16 gap-y-10 md:grid-cols-2">
            {PRINCIPLES.map((p, i) => (
              <li key={p.t} className="flex gap-6 border-t border-white/15 pt-6">
                <span aria-hidden="true" className="gold-shimmer font-display text-6xl leading-none">{i + 1}</span>
                <div>
                  <h3 className="font-display text-3xl">{t(p.t)}</h3>
                  <p className="mt-2 leading-relaxed text-white/75">{t(p.d)}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-5 py-16">
        <SectionHead eyebrow={t("What is here")} title={rich(t("Three parts, *one study*"), "text-primary")} />
        <ul className="mt-12 divide-y divide-line border-y border-line">
          {PARTS.map((p) => (
            <li key={p.t}>
              <Link href={href(locale, p.link)} className="group grid items-center gap-x-8 gap-y-2 py-8 transition-[padding] duration-300 hover:ps-3 md:grid-cols-[14rem_1fr_auto]">
                <span>
                  {locale === "en-pk" && <span lang="ur" dir="rtl" className="urdu block text-start text-3xl font-bold text-primary-dark">{p.ur}</span>}
                  <span className="font-display text-2xl">{t(p.t)}</span>
                </span>
                <span className="max-w-xl leading-relaxed text-ink/80">{t(p.d)}</span>
                <span className="font-semibold text-primary group-hover:underline">{t(p.label)} <span aria-hidden="true" className="inline-block transition-transform group-hover:translate-x-1 rtl:rotate-180">&rarr;</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-4xl px-5 py-16">
          <SectionHead eyebrow={t("A note on authority")} title={t("What this site does not claim")} />
          <div className="prose-ilm !max-w-none">
            <p>{t("Ilm Academy is a study platform. It does not issue fatwas, and nothing on it replaces asking a qualified mufti about your own situation.")}</p>
            <p>{t("It does not award board qualifications. The only certificates it can show are completion records issued by the academy that taught the course, and each one says what it is.")}</p>
            <p>{t("The subject and guide pages describe texts that are commonly studied. Boards and schools differ in what they set and when, so use these pages to orient yourself and follow your own board or teacher for the precise syllabus.")}</p>
          </div>
        </div>
      </section>

      <CtaBand eyebrow={t("Join us")} title={rich(t("Study here, *or teach here.*"), "gold-shimmer")}
        text={t("Free books open without an account. Create one to save your progress, or register your academy to publish courses.")}
        primary={{ label: t("Create a free account"), href: href(locale, "/signup") }} secondary={{ label: t("For academies"), href: href(locale, "/for-academies") }} />
    </main>
  );
}
