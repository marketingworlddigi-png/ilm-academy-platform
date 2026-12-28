import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale, type Locale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { Arrow, rich } from "@/lib/i18n/rich";
import { alternatesFor } from "@/lib/seo";
import { CATEGORIES, CATEGORY_ORDER, PROGRAMS, programsIn, type Program } from "@/content/programs";
import { PageHero } from "@/components/page-hero";
import { ProgramThumb } from "@/components/program-thumb";
import { CtaBand } from "@/components/cta-band";
import { JsonLd } from "@/components/json-ld";
import { webPageLd } from "@/lib/schema";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { COURSES_META, CoursesHub } from "@/components/academy-site/pages/courses";
import { siteCourses } from "@/lib/site-courses-live";

export async function generateMetadata({ params }: PageProps<"/[locale]/programs">): Promise<Metadata> {
  if (isAcademyMode()) return academyMeta({ path: "/courses", title: COURSES_META.title, description: COURSES_META.description });
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getT(locale);
  return {
    title: t("Course topics: Qur'an, Aalim, Arabic and more"),
    description: t("The kinds of course Islamic academies teach online, from the first Qur'an lesson to the full Aalim programme. Each topic explains what it covers and who it suits."),
    alternates: alternatesFor(locale, "/programs"),
  };
}

/** One topic as a row: the poster, the name, a short line, three plain facts and an arrow. The title link covers the whole row. */
function Row({ p, locale }: { p: Program; locale: Locale }) {
  const t = getT(locale);
  const name = t(p.name);
  return (
    <li className="prow group relative grid gap-x-7 gap-y-4 border-b border-line py-7 first:pt-0 last:border-b-0 sm:grid-cols-[15rem_minmax(0,1fr)] sm:items-center">
      <ProgramThumb p={p} name={name} tag={t("Course")} className="rounded-[10px] sm:w-60" />
      <div className="min-w-0">
        <h3 className="font-display text-3xl leading-tight">
          <Link href={href(locale, `/programs/${p.slug}`)} className="outline-offset-4 after:absolute after:inset-0 after:content-['']">{name}</Link>
        </h3>
        <p className="mt-2 max-w-xl leading-relaxed text-muted">{t(p.blurb)}</p>
        <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {([["Duration", p.duration], ["Class length", p.session], ["Suited to", p.who]] as const).map(([k, v]) => (
            <div key={k} className="flex flex-col">
              <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-deep">{t(k)}</dt>
              <dd className="mt-0.5 font-semibold text-ink">{t(v)}</dd>
            </div>
          ))}
        </dl>
        <span aria-hidden="true" className="prow-go mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary"><span>{t("View course")}</span><Arrow /></span>
      </div>
    </li>
  );
}

export default async function ProgramsPage({ params }: PageProps<"/[locale]/programs">) {
  if (isAcademyMode()) return <CoursesHub courses={await siteCourses()} />;
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const title = t("Course topics: Qur'an, Aalim, Arabic and more");
  const description = t("The kinds of course Islamic academies teach online, from the first Qur'an lesson to the full Aalim programme. Each topic explains what it covers and who it suits.");
  return (
    <main>
      <JsonLd data={webPageLd({ locale, path: "/programs", type: "CollectionPage", name: title, description, items: PROGRAMS.map((p) => ({ name: t(p.name), path: `/programs/${p.slug}` })) })} />
      <PageHero
        crumbs={[{ label: t("Home"), path: href(locale) }, { label: t("Course topics"), path: href(locale, "/programs") }]}
        eyebrow={t("Courses")} native="الدورات" nativeLang="ar"
        title={rich(t("Course *topics*"), "gold-shimmer pe-2")}
        blurb={t("Every kind of course our academies teach, from learning the letters to the full Aalim programme. Pick a topic to see what it covers, who it suits and how it usually runs.")}
      >
        <nav aria-label={t("Jump to a group")} className="flex flex-wrap gap-2">
          {CATEGORY_ORDER.map((c) => (
            <a key={c} href={`#${c}`} className="rounded-full border border-white/30 px-4 py-2 text-sm font-semibold text-white/90 transition-colors hover:border-gold hover:text-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">{t(CATEGORIES[c].name)}</a>
          ))}
        </nav>
      </PageHero>

      <div className="mx-auto max-w-6xl px-5 pt-14">
        <aside className="max-w-3xl border-s-4 border-gold bg-sheet px-6 py-5">
          <h2 className="font-display text-2xl">{t("How to read these pages")}</h2>
          <p className="mt-2 leading-relaxed text-muted">{t("The durations, ages and class lengths shown are typical for courses of this kind. Each academy sets its own, so check the course page before you join. Ilm Academy lists courses published by approved academies; it does not teach them itself.")}</p>
        </aside>
      </div>

      {CATEGORY_ORDER.map((c, i) => {
        const cat = CATEGORIES[c];
        return (
          <section key={c} id={c} className={`mx-auto grid max-w-6xl scroll-mt-32 gap-10 px-5 py-16 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-14 ${i > 0 ? "border-t border-line" : ""}`}>
            <div className="lg:sticky lg:top-36 lg:self-start">
              <span aria-hidden="true" lang="ar" dir="rtl" className="arabic-title block w-fit text-7xl leading-none" style={{ color: cat.mid }}>{cat.ar}</span>
              <h2 className="m-wipe mt-5 text-4xl leading-tight">{t(cat.name)}</h2>
              <div className="ornament m-orn mt-5"><span /></div>
              <p className="mt-5 leading-relaxed text-muted">{t(cat.blurb)}</p>
            </div>
            <ul>{programsIn(c).map((p) => <Row key={p.slug} p={p} locale={locale} />)}</ul>
          </section>
        );
      })}

      <CtaBand eyebrow={t("Ready to begin?")} title={rich(t("See the courses *academies have published.*"), "gold-shimmer")}
        text={t("Topics describe the kinds of course available. The courses themselves are published by approved academies, each with its own teacher, schedule and certificate.")}
        primary={{ label: t("Browse courses"), href: href(locale, "/courses") }} secondary={{ label: t("How it works"), href: href(locale, "/how-it-works") }} />
    </main>
  );
}
