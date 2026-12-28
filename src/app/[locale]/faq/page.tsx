import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { rich } from "@/lib/i18n/rich";
import { alternatesFor } from "@/lib/seo";
import { FAQ_GROUPS } from "@/content/site-pages";
import { PageHero } from "@/components/page-hero";
import { CtaBand } from "@/components/cta-band";
import { JsonLd } from "@/components/json-ld";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { FAQ_META, FaqPage as AcademyFaq } from "@/components/academy-site/pages/info";

export async function generateMetadata({ params }: PageProps<"/[locale]/faq">): Promise<Metadata> {
  if (isAcademyMode()) return academyMeta({ path: "/faq", title: FAQ_META.title, description: FAQ_META.description });
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getT(locale);
  return {
    title: t("Frequently asked questions"),
    description: t("Answers about Islamic courses on Ilm Academy, the Darse Nizami, the library, certificates, plans and payments, and teaching."),
    alternates: alternatesFor(locale, "/faq"),
  };
}

export default async function FaqPage({ params }: PageProps<"/[locale]/faq">) {
  if (isAcademyMode()) return <AcademyFaq />;
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  return (
    <main>
      <PageHero
        crumbs={[{ label: t("Home"), path: href(locale) }, { label: t("FAQ"), path: href(locale, "/faq") }]}
        eyebrow={t("Help")} native="سوالات"
        title={rich(t("Questions, *answered.*"), "gold-shimmer pe-2")}
        blurb={t("Plain answers about the courses, the Darse Nizami, the library, plans and payments, and teaching here.")}
      />
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 lg:grid-cols-[14rem_1fr]">
        <nav aria-label={t("Topics")} className="lg:sticky lg:top-28 lg:self-start">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold-deep">{t("Topics")}</p>
          <ul className="mt-4 space-y-1 border-s border-line text-sm">
            {FAQ_GROUPS.map((g) => (
              <li key={g.id}><a href={`#${g.id}`} className="-ms-px block border-s border-transparent py-1.5 ps-4 text-muted transition-colors hover:border-gold-deep hover:text-ink">{t(g.title)}</a></li>
            ))}
          </ul>
        </nav>
        <div className="space-y-16">
          {FAQ_GROUPS.map((g) => (
            <section key={g.id} id={g.id} className="scroll-mt-28">
              <h2 className="text-4xl">{t(g.title)}</h2>
              <div className="ornament mt-5 max-w-xs"><span /></div>
              <div className="mt-6 divide-y divide-line border-y border-line">
                {g.items.map((f) => (
                  <details key={f.q} className="group py-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                      {t(f.q)}<span aria-hidden="true" className="relative h-4 w-4 shrink-0 before:absolute before:inset-x-0 before:top-1/2 before:h-0.5 before:-translate-y-1/2 before:bg-gold-deep after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:bg-gold-deep after:transition-transform group-open:after:scale-y-0" />
                    </summary>
                    <p className="mt-3 max-w-2xl leading-relaxed text-muted">{t(f.a)}</p>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
      <CtaBand eyebrow={t("Still unsure")} title={rich(t("See it *for yourself.*"), "gold-shimmer")} text={t("The library and course pages can be browsed without an account.")}
        primary={{ label: t("Browse the library"), href: href(locale, "/library") }} secondary={{ label: t("How it works"), href: href(locale, "/how-it-works") }} />
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "FAQPage",
        mainEntity: FAQ_GROUPS.flatMap((g) => g.items).map((f) => ({ "@type": "Question", name: t(f.q), acceptedAnswer: { "@type": "Answer", text: t(f.a) } })),
      }} />
    </main>
  );
}
