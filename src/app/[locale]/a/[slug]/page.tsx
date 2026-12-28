import { cache } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { buildAppManifest } from "@/modules/academy-platform/app-manifest";
import { getT } from "@/lib/i18n/t";
import { alternatesFor, alternatesOnHost } from "@/lib/seo";
import { createPublicClient } from "@/lib/supabase/public";
import { StorefrontView, urlOk, type CourseRow } from "@/components/academy/storefront-view";
import { getPublicReviews } from "@/modules/academy-platform/engagement";
import type { Storefront } from "@/modules/academy-platform/types";

// An academy's public page. It is the academy's own site: its name, logo, colours and words, with "Powered by Ilm Academy" only
// when the academy has not turned that off. Anyone can read it; it is cached for two minutes so a busy share link stays cheap.
export const revalidate = 120;

const load = cache(async (slug: string) => {
  const db = createPublicClient();
  const { data: raw } = await db.rpc("academy_storefront", { p_slug: slug });
  const academy = raw as Storefront | null;
  if (!academy) return null;
  const base = db.from("courses");
  const withTerms = await base
    .select("id, slug, title, summary, enrollment_mode, fee_paisa, fee_period, seats, starts_on")
    .eq("academy_id", academy.id).eq("status", "published").is("deleted_at", null).order("published_at", { ascending: false }).limit(60);
  let courses: CourseRow[];
  if (!withTerms.error) courses = (withTerms.data ?? []) as unknown as CourseRow[];
  else {
    // Before migration 25 a course has no fee or admission mode: show it as an open course.
    const plain = await db.from("courses").select("id, slug, title, summary")
      .eq("academy_id", academy.id).eq("status", "published").is("deleted_at", null).order("published_at", { ascending: false }).limit(60);
    courses = (plain.data ?? []).map((c) => ({ ...c, enrollment_mode: "open" as const, fee_paisa: 0, fee_period: "one_time", seats: null, starts_on: null }));
  }
  return { academy, courses };
});

/** The academy's live own address, if it has one. Read apart from the page data so a database without migration 35 still serves the page. */
const ownHost = cache(async (slug: string): Promise<string | null> => {
  const { data, error } = await createPublicClient().rpc("academy_domain", { p_slug: slug });
  return !error && typeof data === "string" && data ? data : null;
});

export async function generateMetadata({ params }: PageProps<"/[locale]/a/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const data = await load(slug);
  if (!data) return { title: "Academy not found", robots: { index: false, follow: false } };
  const { academy } = data;
  const t = getT(locale);
  const description = (academy.tagline || academy.description || t("Admissions for {academy}: courses, teachers and how to apply.", { academy: academy.name })).slice(0, 160);
  const title = t("{academy}: Islamic courses online", { academy: academy.name });
  const own = await ownHost(academy.slug);
  const image = urlOk(academy.cover_url) ? academy.cover_url : urlOk(academy.logo_url) ? academy.logo_url : null;
  return {
    // "absolute" so a white-labelled page never carries the platform's name in its title.
    title: { absolute: title },
    description,
    // On its own address the academy page is that address's home page, and search engines are told so.
    alternates: own ? alternatesOnHost(locale, own) : alternatesFor(locale, `/a/${academy.slug}`),
    openGraph: { title, description, type: "website", ...(image ? { images: [image] } : {}) },
    // "Add to home screen" installs this academy, named and coloured as the academy chose, not the platform.
    manifest: `/api/academy-manifest/${academy.slug}?l=${locale}`,
    appleWebApp: { title: buildAppManifest(academy, locale).short_name },
  };
}

export async function generateViewport({ params }: PageProps<"/[locale]/a/[slug]">): Promise<Viewport> {
  const { slug } = await params;
  const data = await load(slug);
  return data?.academy.brand_color && /^#[0-9a-fA-F]{6}$/.test(data.academy.brand_color) ? { themeColor: data.academy.brand_color } : {};
}

export default async function AcademyPage({ params }: PageProps<"/[locale]/a/[slug]">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const data = await load(slug);
  if (!data) notFound();
  // Null when migration 42 has not been run: the page then simply has no reviews and no question form.
  const reviews = await getPublicReviews(data.academy.slug);
  return <StorefrontView academy={data.academy} courses={data.courses} locale={locale} reviews={reviews} />;
}
