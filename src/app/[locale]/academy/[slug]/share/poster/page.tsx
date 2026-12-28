import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Page, PageHead } from "@/components/dash/ui";
import { academyUrl, getCourseStats, requireAcademy } from "@/modules/academy-platform/data";
import { PosterMaker } from "./poster-maker";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Poster maker", robots: { index: false, follow: false } };

export default async function PosterPage({ params }: PageProps<"/[locale]/academy/[slug]/share/poster">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireAcademy(locale, slug);
  const courses = migrated ? ((await getCourseStats(academy.id)) ?? []).filter((c) => c.status === "published").map((c) => c.title) : [];
  const page = academyUrl(academy.slug, locale).replace(/^https?:\/\//, "").replace(/\/$/, "");

  return (
    <Page>
      <PageHead kicker="Share your page" title="Poster maker"
        intro="Make an admissions poster for WhatsApp, Instagram or the notice board. Pick a style, type what it should say in English, Urdu or Arabic, and download the picture."
        actions={<Link className="btn btn-ghost" href={href(locale, `/academy/${academy.slug}/share`)}>Back to sharing</Link>} />
      <PosterMaker slug={academy.slug} name={academy.name} logoUrl={academy.logo_url} brand={academy.brand_color ?? ""} accent={academy.accent_color ?? ""}
        contact={academy.contact_whatsapp ?? ""} web={page} courses={courses} />
    </Page>
  );
}
