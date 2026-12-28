import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { rich } from "@/lib/i18n/rich";
import { alternatesFor } from "@/lib/seo";
import { GUIDES, guideBySlug } from "@/content/guides";
import { subjectBySlug, subjectName } from "@/content/subjects";
import { PageHero } from "@/components/page-hero";
import { Article } from "@/components/article";
import { CtaBand } from "@/components/cta-band";
import { JsonLd } from "@/components/json-ld";
import { articleLd } from "@/lib/schema";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { GuidePage as AcademyGuidePage } from "@/components/academy-site/pages/guides";
import { GUIDES as ACADEMY_GUIDES, guideBySlug as academyGuide } from "@/content/academy/guides";

export const generateStaticParams = () => (isAcademyMode() ? ACADEMY_GUIDES.map((g) => ({ slug: g.slug })) : GUIDES.map((g) => ({ slug: g.slug })));

export async function generateMetadata({ params }: PageProps<"/[locale]/guides/[slug]">): Promise<Metadata> {
  if (isAcademyMode()) {
    const g = academyGuide((await params).slug);
    return g ? academyMeta({ path: `/guides/${g.slug}`, title: g.seoTitle, description: g.description }) : {};
  }
  const { locale, slug } = await params;
  const g = guideBySlug(slug);
  if (!isLocale(locale) || !g) return { title: "Not found", robots: { index: false } };
  const t = getT(locale);
  return { title: t(g.title), description: t(g.dek), alternates: alternatesFor(locale, `/guides/${g.slug}`) };
}

export default async function GuidePage({ params }: PageProps<"/[locale]/guides/[slug]">) {
  if (isAcademyMode()) {
    const g = academyGuide((await params).slug);
    if (!g) notFound();
    return <AcademyGuidePage guide={g} />;
  }
  const { locale, slug } = await params;
  const g = guideBySlug(slug);
  if (!isLocale(locale) || !g) notFound();
  const t = getT(locale);
  const related = g.related.flatMap((r) => { const s = subjectBySlug(r); return s ? [s] : []; });
  const others = GUIDES.filter((x) => x.slug !== g.slug).slice(0, 3);
  return (
    <main>
      <PageHero
        crumbs={[{ label: t("Home"), path: href(locale) }, { label: t("Guides"), path: href(locale, "/guides") }, { label: t(g.title), path: href(locale, `/guides/${g.slug}`) }]}
        eyebrow={`${t(g.category)} · ${t("{n} min read", { n: g.minutes })}`} title={t(g.title)} blurb={t(g.dek)}
      />
      <Article intro={g.intro} sections={g.sections} locale={locale} />

      <section className="border-y border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-14 md:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold-deep">{t("Subjects mentioned")}</p>
            <ul className="mt-4 space-y-3">
              {related.map((s) => (
                <li key={s.slug}>
                  <Link href={href(locale, `/subjects/${s.slug}`)} className="group flex items-baseline gap-4">
                    <span lang="ar" dir="rtl" className="arabic-title min-w-24 whitespace-nowrap text-4xl text-primary-dark">{s.ar}</span>
                    {locale !== "ar" && <span className="font-display text-2xl underline-offset-4 group-hover:underline">{subjectName(s, locale)}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold-deep">{t("More guides")}</p>
            <ul className="mt-4 space-y-3">
              {others.map((o) => (
                <li key={o.slug}><Link href={href(locale, `/guides/${o.slug}`)} className="font-display text-2xl leading-snug underline-offset-4 hover:underline">{t(o.title)}</Link></li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <CtaBand eyebrow={t("Keep going")} title={rich(t("Study with *the books in hand.*"), "gold-shimmer")}
        text={t("The library arranges books by board, darja and subject, so the text a guide describes is easy to find.")}
        primary={{ label: t("Open the library"), href: href(locale, "/library") }} secondary={{ label: t("All guides"), href: href(locale, "/guides") }} />

      <JsonLd data={articleLd({ locale, path: `/guides/${g.slug}`, headline: t(g.title), description: t(g.dek), section: t("Study guides") })} />
    </main>
  );
}
