import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { rich } from "@/lib/i18n/rich";
import { msg } from "@/lib/i18n/format";
import { alternatesFor } from "@/lib/seo";
import { HOW_STEPS } from "@/content/site-pages";
import { PageHero, SectionHead } from "@/components/page-hero";
import { CtaBand } from "@/components/cta-band";
import { JsonLd } from "@/components/json-ld";
import { webPageLd } from "@/lib/schema";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { HowPage as AcademyHow } from "@/components/academy-site/pages/info";
import { HOW as ACADEMY_HOW } from "@/content/academy/policies";

export async function generateMetadata({ params }: PageProps<"/[locale]/how-it-works">): Promise<Metadata> {
  if (isAcademyMode()) return academyMeta({ path: "/how-it-works", title: ACADEMY_HOW.seoTitle, description: ACADEMY_HOW.description });
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getT(locale);
  return {
    title: t("How Ilm Academy works for students"),
    description: t("From choosing what to study to finishing a course: how the course topics, library, courses, quizzes, notes and certificates fit together."),
    alternates: alternatesFor(locale, "/how-it-works"),
  };
}

const TOOLS: Array<[string, string]> = [
  [msg("Reader"), msg("Books open in the browser reader, page by page, with nothing to download or install.")],
  [msg("Notes"), msg("Keep personal notes beside each lesson. They stay private to your account.")],
  [msg("Questions"), msg("Ask a question under a lesson and read the answers given by the teacher and other students.")],
  [msg("Quizzes"), msg("Short quizzes after a lesson show what has stuck and what needs another pass.")],
  [msg("Assignments"), msg("Written work is submitted to the teacher for review.")],
  [msg("Certificate"), msg("Finishing a course can issue a certificate with a code that anyone can verify.")],
];

export default async function HowItWorksPage({ params }: PageProps<"/[locale]/how-it-works">) {
  if (isAcademyMode()) return <AcademyHow />;
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  return (
    <main>
      <JsonLd data={webPageLd({ locale, path: "/how-it-works", type: "WebPage", name: t("How Ilm Academy works for students"), description: t("From choosing what to study to finishing a course: how the course topics, library, courses, quizzes, notes and certificates fit together.") })} />
      <PageHero
        crumbs={[{ label: t("Home"), path: href(locale) }, { label: t("How it works"), path: href(locale, "/how-it-works") }]}
        eyebrow={t("For students")} native="طریقہ"
        title={rich(t("Four steps from *first page* to finished course."), "gold-shimmer pe-2")}
        blurb={t("Ilm Academy is built around the way a student moves through a course of study: choose what to learn, find the books, study with a teacher, and prove what you have learned.")}
      />

      <div className="mx-auto max-w-6xl px-5 py-16">
        <ol className="space-y-0">
          {HOW_STEPS.map((s) => (
            <li key={s.n} className="grid gap-x-12 gap-y-4 border-t border-line py-12 first:border-t-0 first:pt-0 md:grid-cols-[8rem_1fr_1fr]">
              <span aria-hidden="true" className="font-display text-8xl leading-none text-vermilion">{s.n}</span>
              <div>
                <h2 className="text-4xl leading-tight">{t(s.title)}</h2>
                <p className="mt-3 text-lg leading-relaxed text-muted">{t(s.text)}</p>
              </div>
              <ul className="space-y-3 self-center md:border-s md:border-line md:ps-10">
                {s.points.map((p) => (
                  <li key={p} className="flex gap-3 leading-relaxed text-ink/85"><span aria-hidden="true" className="mt-2.5 h-1.5 w-1.5 shrink-0 rotate-45 bg-gold" />{t(p)}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </div>

      <section className="khatam relative text-white">
        <div className="relative mx-auto max-w-6xl px-5 py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">{t("Inside a lesson")}</p>
          <h2 className="mt-3 max-w-2xl text-4xl sm:text-5xl">{rich(t("Everything a student needs, *beside the text*"), "gold-shimmer")}</h2>
          <dl className="mt-12 grid gap-px overflow-hidden rounded-[10px] border border-white/15 bg-white/15 sm:grid-cols-2 lg:grid-cols-3">
            {TOOLS.map(([k, d]) => (
              <div key={k} className="bg-primary-dark/90 p-7">
                <dt className="font-display text-3xl text-gold">{t(k)}</dt>
                <dd className="mt-2 leading-relaxed text-white/75">{t(d)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-5 py-16">
        <SectionHead eyebrow={t("Plans")} title={rich(t("Free first, *Premium when you need it*"), "text-primary")} />
        <div className="prose-ilm !max-w-none">
          <p>{t("An account is free. Every book and course marked Free opens with it. Premium unlocks the titles marked Premium for as long as your plan lasts.")}</p>
          <p>{t("Payment is by bank transfer, JazzCash or Easypaisa. You pay, upload the proof of payment, and a person verifies it. Your payments page shows the status at every stage.")}</p>
        </div>
      </div>

      <CtaBand eyebrow={t("Start now")} title={rich(t("Create your account *and begin.*"), "gold-shimmer")}
        text={t("It is free to join. You can browse the library without an account and sign up when you are ready to read.")}
        primary={{ label: t("Create a free account"), href: href(locale, "/signup") }} secondary={{ label: t("See plans"), href: href(locale, "/pricing") }} />
    </main>
  );
}
