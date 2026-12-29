/* The thumbnails are served as-is (images.unoptimized), so plain <img> is the intended way to show them. */
/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { rich } from "@/lib/i18n/rich";
import { alternatesFor } from "@/lib/seo";
import { PageHero } from "@/components/page-hero";
import { JsonLd } from "@/components/json-ld";
import { webPageLd } from "@/lib/schema";
import { PHOTOS, licenceDeed } from "@/content/banners";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { AcademyPhotoCredits, CREDITS_META } from "@/components/academy-site/pages/credits";

export async function generateMetadata({ params }: PageProps<"/[locale]/photo-credits">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  if (isAcademyMode()) return academyMeta({ path: "/photo-credits", title: CREDITS_META.title, description: CREDITS_META.description });
  const t = getT(locale);
  return {
    title: t("Photo credits: who took the pictures on Ilm Academy"),
    description: t("The photographer, licence and original Wikimedia Commons page for every photograph shown on Ilm Academy."),
    alternates: alternatesFor(locale, "/photo-credits"),
  };
}

/** The credits for every photograph in PHOTOS, which is what the hero and the banner sliders draw from. */
export default async function PhotoCreditsPage({ params }: PageProps<"/[locale]/photo-credits">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  if (isAcademyMode()) return <AcademyPhotoCredits />;
  const t = getT(locale);
  const photos = Object.values(PHOTOS).filter((p) => !("own" in p));
  return (
    <main>
      <JsonLd data={webPageLd({ locale, path: "/photo-credits", type: "WebPage", name: t("Photo credits: who took the pictures on Ilm Academy"), description: t("The photographer, licence and original Wikimedia Commons page for every photograph shown on Ilm Academy.") })} />
      <PageHero
        crumbs={[{ label: t("Home"), path: href(locale) }, { label: t("Photo credits"), path: href(locale, "/photo-credits") }]}
        eyebrow={t("Trust")} title={rich(t("Photo *credits.*"), "gold-shimmer pe-2")}
        blurb={t("Every photograph on the site, with its photographer, its licence and a link to the original.")}
      />
      <div className="mx-auto max-w-4xl px-5 py-16">
        <p className="text-lg leading-[1.8] text-ink/85">
          {t("The photographs of madrasas, mosques and manuscripts on this site are free-licence images from Wikimedia Commons. We are grateful to the photographers who shared them. Each is listed here with its photographer, the licence it was shared under and a link to the original.")}
        </p>
        <p className="mt-4 text-sm leading-7 text-muted">
          {t("The photographs have been converted to WebP, resized and cropped to fit the page, and some sit under a darker overlay so that text stays readable. Nothing else has been changed.")}
        </p>

        <ol className="mt-10 divide-y divide-line border-y border-line">
          {photos.map((p) => {
            const deed = licenceDeed(p.licence);
            const licence = p.licence === "Public domain" ? t("Public domain") : p.licence;
            return (
              <li key={p.slug} className="grid gap-4 py-6 sm:grid-cols-[11rem_1fr] sm:gap-6">
                <img
                  src={`/images/banners/${p.slug}-960.webp`}
                  width={p.w}
                  height={p.h}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="aspect-[4/3] w-full rounded-lg bg-line object-cover sm:w-44"
                  style={{ backgroundColor: p.bg }}
                />
                <div className="min-w-0">
                  <h2 className="font-display text-xl leading-snug text-primary-dark">{t(p.caption)}</h2>
                  <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm leading-6">
                    {p.author && (
                      <>
                        <dt className="text-muted">{t("Photographer")}</dt>
                        <dd className="font-medium text-ink" dir="auto">{p.author}</dd>
                      </>
                    )}
                    <dt className="text-muted">{t("Licence")}</dt>
                    <dd className="font-medium text-ink">
                      {deed ? (
                        <a href={deed} target="_blank" rel="noopener noreferrer" className="underline decoration-gold-deep underline-offset-4 hover:text-primary">{licence}</a>
                      ) : licence}
                    </dd>
                  </dl>
                  <a href={p.source} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-semibold text-primary underline decoration-gold-deep underline-offset-4 hover:text-primary-dark">
                    {t("View original on Wikimedia Commons")}
                  </a>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </main>
  );
}
