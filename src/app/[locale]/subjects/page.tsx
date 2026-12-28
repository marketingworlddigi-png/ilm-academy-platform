import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { Arrow, rich } from "@/lib/i18n/rich";
import { alternatesFor } from "@/lib/seo";
import { SUBJECTS, subjectName } from "@/content/subjects";
import { PageHero, SectionHead } from "@/components/page-hero";
import { CtaBand } from "@/components/cta-band";
import { JsonLd } from "@/components/json-ld";
import { webPageLd } from "@/lib/schema";

export async function generateMetadata({ params }: PageProps<"/[locale]/subjects">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getT(locale);
  return {
    title: t("The ten core Darse Nizami subjects explained"),
    description: t("Nahw, Sarf, Mantiq, Balaghah, Fiqh, Usul al-Fiqh, Hadith, Tafsir, Aqidah and Faraid: what each subject covers, which classical texts are commonly studied and how to approach it."),
    alternates: alternatesFor(locale, "/subjects"),
  };
}

export default async function SubjectsPage({ params }: PageProps<"/[locale]/subjects">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  return (
    <main>
      <JsonLd data={webPageLd({ locale, path: "/subjects", type: "CollectionPage", name: t("The ten core Darse Nizami subjects explained"), description: t("Nahw, Sarf, Mantiq, Balaghah, Fiqh, Usul al-Fiqh, Hadith, Tafsir, Aqidah and Faraid: what each subject covers, which classical texts are commonly studied and how to approach it.") })} />
      <PageHero
        crumbs={[{ label: t("Home"), path: href(locale) }, { label: t("Subjects"), path: href(locale, "/subjects") }]}
        eyebrow={t("The curriculum")} native="علوم" nativeLang="ar"
        title={rich(t("Ten sciences, *one course.*"), "gold-shimmer pe-2")}
        blurb={t("The Darse Nizami is built from ten core subjects. Each page explains what the subject studies, the classical texts commonly read, and how to approach it.")}
      />
      <div className="mx-auto max-w-6xl px-5 py-16">
        <SectionHead eyebrow={t("Read in this order")} title={rich(t("From the language to *the sources*"), "text-primary")}
          lead={t("The subjects are listed roughly in the order a student meets them. The early ones are tools; the later ones use those tools on the Quran and Hadith.")} />
        <ol className="mt-12 border-t border-line">
          {SUBJECTS.map((s, i) => (
            <li key={s.slug} className="border-b border-line">
              <Link href={href(locale, `/subjects/${s.slug}`)} className="group grid items-center gap-x-8 gap-y-3 py-9 transition-[padding] duration-300 hover:ps-4 sm:grid-cols-[4rem_minmax(0,14rem)_1fr_auto]">
                <span aria-hidden="true" className="font-display text-5xl leading-none text-vermilion">{String(i + 1).padStart(2, "0")}</span>
                <span lang="ar" dir="rtl" className="arabic-title text-start text-6xl leading-none text-primary-dark transition-colors group-hover:text-primary">{s.ar}</span>
                <span>
                  {locale !== "ar" && <span className="font-display block text-3xl leading-tight">{subjectName(s, locale)}</span>}
                  <span className="mt-1 block text-muted">{t(s.field)}</span>
                  <span className="mt-2 block text-xs font-semibold uppercase tracking-[0.18em] text-gold-deep">{t(s.stage)}</span>
                </span>
                <span className="hidden text-2xl text-gold-deep sm:block"><Arrow /></span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
      <CtaBand eyebrow={t("Ready to begin")} title={rich(t("Open the library, *pick your darja.*"), "gold-shimmer")}
        text={t("Every subject here has books and courses filed under its darja. Start where you are.")}
        primary={{ label: t("Browse the library"), href: href(locale, "/library") }} secondary={{ label: t("Read the Darse Nizami roadmap"), href: href(locale, "/darse-nizami") }} />
    </main>
  );
}
