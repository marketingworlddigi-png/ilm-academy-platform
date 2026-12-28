import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, htmlLangOf, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { rich } from "@/lib/i18n/rich";
import { alternatesFor } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site";
import { GLOSSARY, TERM_COUNT } from "@/content/glossary";
import { PageHero } from "@/components/page-hero";
import { CtaBand } from "@/components/cta-band";
import { JsonLd } from "@/components/json-ld";

export async function generateMetadata({ params }: PageProps<"/[locale]/glossary">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getT(locale);
  return {
    title: t("Glossary of Islamic study terms: matn, sharh, hashiya, sanad and more"),
    description: t("A plain-language glossary of the terms students of the Islamic sciences meet: books, ranks, Arabic grammar and law."),
    alternates: alternatesFor(locale, "/glossary"),
  };
}

export default async function GlossaryPage({ params }: PageProps<"/[locale]/glossary">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const latin = locale === "en-pk";
  return (
    <main>
      <PageHero
        crumbs={[{ label: t("Home"), path: href(locale) }, { label: t("Glossary"), path: href(locale, "/glossary") }]}
        eyebrow={t("Glossary")} native="مصطلحات" nativeLang="ar"
        title={rich(t("Words every student *meets early.*"), "gold-shimmer")}
        blurb={t("{n} terms used in Islamic study, explained in plain language.", { n: TERM_COUNT })}
      />

      <nav aria-label={t("Jump to a group")} className="border-b border-line bg-surface/95">
        <ul className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-5 py-3 text-sm">
          {GLOSSARY.map((g) => (
            <li key={g.id} className="shrink-0">
              <a href={`#${g.id}`} className="inline-flex items-center gap-2 rounded-full border border-line bg-sheet px-4 py-1.5 font-semibold text-ink transition-colors hover:border-primary hover:text-primary">
                {t(g.title)}<span className="text-xs font-normal text-muted">{g.terms.length}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mx-auto max-w-6xl px-5 py-16">
        {GLOSSARY.map((g, gi) => (
          <section key={g.id} id={g.id} className={`scroll-mt-36 grid gap-x-14 gap-y-6 lg:grid-cols-[16rem_1fr] ${gi > 0 ? "mt-20 border-t border-line pt-16" : ""}`}>
            <div className="lg:sticky lg:top-44 lg:self-start">
              <p aria-hidden="true" className="font-display text-8xl leading-none text-primary/20">{gi + 1}</p>
              <h2 className="mt-2 text-3xl sm:text-4xl">{t(g.title)}</h2>
              <div className="ornament mt-4"><span /></div>
            </div>
            <dl className="divide-y divide-line border-y border-line">
              {g.terms.map((x) => (
                <div key={x.slug} id={x.slug} className="grid scroll-mt-40 items-baseline gap-x-8 gap-y-2 py-6 md:grid-cols-[minmax(0,13rem)_1fr]">
                  <dt>
                    <span lang="ar" dir="rtl" className="arabic-title block text-start text-4xl text-primary-dark">{x.ar}</span>
                    {latin && <span className="font-display mt-1 block text-xl text-ink">{x.en}</span>}
                  </dt>
                  <dd className="leading-relaxed text-ink/80">{t(x.def)}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <p className="mt-16 text-center text-sm text-muted">
          <Link href={href(locale, "/subjects")} className="font-semibold text-primary underline-offset-4 hover:underline">{t("Explore the subjects")}</Link>
        </p>
      </div>

      <CtaBand eyebrow={t("Keep learning")} title={rich(t("See these words *in the books.*"), "gold-shimmer")}
        text={t("Open the library to meet matn, sharh and hashiya in the texts themselves, filed by board and darja.")}
        primary={{ label: t("Open the library"), href: href(locale, "/library") }} secondary={{ label: t("Study guides"), href: href(locale, "/guides") }} />

      <JsonLd data={{
        "@context": "https://schema.org", "@type": "DefinedTermSet", name: t("Glossary"), inLanguage: htmlLangOf(locale),
        url: absoluteUrl(href(locale, "/glossary")),
        hasDefinedTerm: GLOSSARY.flatMap((g) => g.terms).map((x) => ({ "@type": "DefinedTerm", name: latin ? x.en : x.ar, alternateName: x.ar, description: t(x.def), url: absoluteUrl(href(locale, `/glossary#${x.slug}`)) })),
      }} />
    </main>
  );
}
