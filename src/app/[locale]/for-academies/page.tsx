import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { rich } from "@/lib/i18n/rich";
import { msg } from "@/lib/i18n/format";
import { alternatesFor } from "@/lib/seo";
import { PageHero, SectionHead } from "@/components/page-hero";
import { CtaBand } from "@/components/cta-band";
import { JsonLd } from "@/components/json-ld";
import { webPageLd } from "@/lib/schema";

export async function generateMetadata({ params }: PageProps<"/[locale]/for-academies">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getT(locale);
  return {
    title: t("For academies and teachers: publish Darse Nizami courses online"),
    description: t("Register your academy, publish lesson-by-lesson courses with quizzes and assignments, answer student questions and issue verifiable completion certificates."),
    alternates: alternatesFor(locale, "/for-academies"),
  };
}

const STEPS: Array<{ t: string; d: string }> = [
  { t: msg("Register your academy"), d: msg("Tell us who you are, who teaches and which subjects you offer. Your application is reviewed before anything is published.") },
  { t: msg("Build a course"), d: msg("Add lessons in order. Attach a video or reading, write the notes, and set a quiz or assignment where it helps.") },
  { t: msg("Teach and answer"), d: msg("Students ask questions under each lesson. You answer in the open, so every student sees the explanation.") },
  { t: msg("Issue certificates"), d: msg("When a student finishes, a completion certificate is issued with a code anyone can check.") },
];

const TOOLS: Array<[string, string]> = [
  [msg("Courses and lessons"), msg("Structure a course as ordered lessons, each with a video link, notes and, if you wish, a linked book from the library.")],
  [msg("Quizzes"), msg("Check understanding after a lesson and see how the class is doing.")],
  [msg("Assignments"), msg("Collect written work and review it with feedback.")],
  [msg("Questions and answers"), msg("A thread under each lesson keeps explanations where the next student will find them, with tools to hide a post.")],
  [msg("Certificates"), msg("Verifiable completion certificates, each with its own code.")],
  [msg("Academy console"), msg("One place to manage your courses, lessons and students.")],
];

export default async function ForAcademiesPage({ params }: PageProps<"/[locale]/for-academies">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  return (
    <main>
      <JsonLd data={webPageLd({ locale, path: "/for-academies", type: "WebPage", name: t("For academies and teachers: publish Darse Nizami courses online"), description: t("Register your academy, publish lesson-by-lesson courses with quizzes and assignments, answer student questions and issue verifiable completion certificates.") })} />
      <PageHero
        crumbs={[{ label: t("Home"), path: href(locale) }, { label: t("For academies"), path: href(locale, "/for-academies") }]}
        eyebrow={t("For academies and teachers")} native="اساتذہ کے لیے"
        title={rich(t("Teach the syllabus *you already teach.*"), "gold-shimmer pe-2")}
        blurb={t("Ilm Academy gives madrasas and individual teachers a place to publish their courses online, organised by the same board, darja and subject their students already know.")}
      />

      <div className="mx-auto max-w-6xl px-5 py-16">
        <SectionHead eyebrow={t("How it works")} title={rich(t("From application to *first class*"), "text-primary")} />
        <ol className="mt-12 grid gap-px overflow-hidden rounded-[10px] border border-line bg-line md:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.t} className="bg-sheet p-7">
              <span aria-hidden="true" className="font-display text-6xl leading-none text-vermilion">{i + 1}</span>
              <h3 className="font-display mt-4 text-2xl leading-tight">{t(s.t)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{t(s.d)}</p>
            </li>
          ))}
        </ol>
      </div>

      <section className="khatam relative text-white">
        <div className="relative mx-auto grid max-w-6xl gap-12 px-5 py-20 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">{t("The toolkit")}</p>
            <h2 className="mt-3 text-4xl sm:text-5xl">{rich(t("What you get *on day one*"), "gold-shimmer")}</h2>
            <p className="mt-5 text-lg text-white/75">{t("Everything needed to run a course from first lesson to certificate, without building your own site.")}</p>
          </div>
          <dl className="divide-y divide-white/15 border-y border-white/15">
            {TOOLS.map(([k, d]) => (
              <div key={k} className="grid gap-x-8 gap-y-1 py-5 sm:grid-cols-[13rem_1fr]">
                <dt className="font-display text-2xl text-gold">{t(k)}</dt>
                <dd className="leading-relaxed text-white/75">{t(d)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-5 py-16">
        <SectionHead eyebrow={t("Our standard")} title={rich(t("What we ask of *every academy*"), "text-primary")} />
        <div className="prose-ilm !max-w-none">
          <p>{t("Students trust a named teacher. We ask each academy to say who teaches, which texts they teach and which board or tradition the course follows. New academies are reviewed before they can publish.")}</p>
          <p>{t("Where a course uses books, we ask that you have the right to share them, and the library shows the permission on record.")}</p>
          <p>{t("We ask academies to describe their certificates honestly, as a record of completing that course.")}</p>
        </div>
      </div>

      <CtaBand eyebrow={t("Teach with us")} title={rich(t("Register *your academy.*"), "gold-shimmer")}
        text={t("The application takes a few minutes. We review it, and once approved you can publish your first course.")}
        primary={{ label: t("Register your academy"), href: href(locale, "/academy/register") }} secondary={{ label: t("How students learn"), href: href(locale, "/how-it-works") }} />
    </main>
  );
}
