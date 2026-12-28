import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { Arrow } from "@/lib/i18n/rich";
import { CATEGORIES, PROGRAMS } from "@/content/programs";
import { alternatesFor } from "@/lib/seo";
import { createPublicClient } from "@/lib/supabase/public";
import { CourseFilter } from "@/components/course-filter";
import { courseIsPremium } from "@/modules/courses/access";
import { listCourses } from "@/modules/courses/listing";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { BannerSection } from "@/components/banner-section";
import { webPageLd } from "@/lib/schema";

export const revalidate = 300;

export async function generateMetadata({ params }: PageProps<"/[locale]/courses">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getT(locale);
  return {
    title: t("Courses from approved academies"),
    description: t("Browse courses published by approved academies. Create a free account to join a course and open its lessons."),
    alternates: alternatesFor(locale, "/courses"),
  };
}

export default async function CoursesPage({ params }: PageProps<"/[locale]/courses">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  // Anonymous client: RLS returns only published courses of active academies.
  const db = createPublicClient();
  const courses = await listCourses((cols) => db.from("courses").select(cols)
    .eq("status", "published").is("deleted_at", null).order("published_at", { ascending: false }).limit(60));

  return (
    <main className="mx-auto max-w-5xl px-5 py-12">
      <JsonLd data={webPageLd({ locale, path: "/courses", type: "CollectionPage", name: t("Courses from approved academies"), description: t("Browse courses published by approved academies. Create a free account to join a course and open its lessons.") })} />
      <Breadcrumbs crumbs={[{ label: t("Home"), path: href(locale) }, { label: t("Courses"), path: href(locale, "/courses") }]} />
      <h1 className="mt-4 font-display text-3xl font-semibold sm:text-4xl">{t("Courses")}</h1>
      <p className="mt-2 max-w-2xl text-ink-soft">{t("Courses are run by approved academies. Anyone can read the outline and the free previews; create a free account to join a course. A fee, where a course has one, is set and collected by the academy.")}</p>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[14px] border border-gold/60 bg-paper-2/70 px-5 py-4">
        <div className="min-w-0 max-w-xl">
          <p className="font-display text-xl font-semibold">{t("Want a place quickly?")}</p>
          <p className="mt-0.5 text-sm text-ink-soft">{t("Use Quick admission: choose a course and fill one short form. Your account and your place are done together.")}</p>
        </div>
        <Link href={href(locale, "/quick-admission")} className="btn btn-primary shrink-0">{t("Quick admission")} <Arrow /></Link>
      </div>
      <div className="mt-8"><BannerSection locale={locale} set="courses" size="compact" /></div>
      <nav aria-labelledby="by-topic" className="mt-10 rounded-[14px] border border-line bg-sheet p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="by-topic" className="font-display text-2xl">{t("Browse by topic")}</h2>
          <Link href={href(locale, "/programs")} className="text-sm font-semibold text-primary hover:underline">{t("See all course topics")} <Arrow /></Link>
        </div>
        <p className="mt-1 max-w-2xl text-sm text-muted">{t("Not sure which course to take? Start from a topic, then see which academies teach it.")}</p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {PROGRAMS.map((p) => (
            <li key={p.slug}>
              <Link href={href(locale, `/programs/${p.slug}`)} className="group inline-flex items-center gap-2 rounded-full border border-line bg-surface py-1.5 pe-4 ps-3 text-sm font-semibold transition-colors hover:border-gold hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
                <span aria-hidden="true" className="h-2 w-2 shrink-0 rotate-45" style={{ backgroundColor: CATEGORIES[p.cat].mid }} />
                {t(p.name)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {courses.length === 0 ? (
        <p className="mt-10 rounded-xl border border-line p-6 text-ink-soft">{t("No courses are published yet.")} <Link className="text-brand underline" href={href(locale, "/library")}>{t("Open the library")}</Link></p>
      ) : (
        <CourseFilter courses={courses.map((c) => ({ id: c.id, href: href(locale, `/courses/${c.academy.slug}/${c.slug}`), title: c.title, summary: c.summary, academy: c.academy.name, premium: courseIsPremium(c) }))}
          labels={{ all: t("All"), free: t("Free"), premium: t("Premium"), filter: t("Filter courses"), shown: Array.from({ length: courses.length + 1 }, (_, n) => t.n(n, "{n} course shown", "{n} courses shown")) }} />
      )}
    </main>
  );
}
