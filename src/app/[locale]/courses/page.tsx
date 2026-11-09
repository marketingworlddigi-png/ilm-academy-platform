import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { alternatesFor } from "@/lib/seo";
import { createPublicClient } from "@/lib/supabase/public";
import { CourseFilter } from "@/components/course-filter";
import { courseIsPremium } from "@/modules/courses/access";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { webPageLd } from "@/lib/schema";

export const revalidate = 300;

export async function generateMetadata({ params }: PageProps<"/[locale]/courses">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getT(locale);
  return {
    title: t("Courses from approved academies"),
    description: t("Browse courses published by approved academies. Create a free account to enroll and open every lesson."),
    alternates: alternatesFor(locale, "/courses"),
  };
}

export default async function CoursesPage({ params }: PageProps<"/[locale]/courses">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  // Anonymous client: RLS returns only published courses of active academies.
  const { data } = await createPublicClient()
    .from("courses").select("id, slug, title, summary, academies!inner(slug, name)")
    .eq("status", "published").is("deleted_at", null).order("published_at", { ascending: false }).limit(60);
  const courses = (data ?? []).flatMap((c) => { const a = [c.academies].flat()[0]; return a ? [{ ...c, academy: a }] : []; });

  return (
    <main className="mx-auto max-w-5xl px-5 py-12">
      <JsonLd data={webPageLd({ locale, path: "/courses", type: "CollectionPage", name: t("Courses from approved academies"), description: t("Browse courses published by approved academies. Create a free account to enroll and open every lesson.") })} />
      <Breadcrumbs crumbs={[{ label: t("Home"), path: href(locale) }, { label: t("Courses"), path: href(locale, "/courses") }]} />
      <h1 className="mt-4 font-display text-3xl font-semibold sm:text-4xl">{t("Courses")}</h1>
      <p className="mt-2 max-w-2xl text-ink-soft">{t("Courses are run by approved academies. Anyone can read the outline; create a free account to enroll and open every lesson.")}</p>
      {courses.length === 0 ? (
        <p className="mt-10 rounded-xl border border-line p-6 text-ink-soft">{t("No courses are published yet.")} <Link className="text-brand underline" href={href(locale, "/library")}>{t("Open the library")}</Link></p>
      ) : (
        <CourseFilter courses={courses.map((c) => ({ id: c.id, href: href(locale, `/courses/${c.academy.slug}/${c.slug}`), title: c.title, summary: c.summary, academy: c.academy.name, premium: courseIsPremium(c) }))}
          labels={{ all: t("All"), free: t("Free"), premium: t("Premium"), filter: t("Filter courses"), shown: Array.from({ length: courses.length + 1 }, (_, n) => t.n(n, "{n} course shown", "{n} courses shown")) }} />
      )}
    </main>
  );
}
