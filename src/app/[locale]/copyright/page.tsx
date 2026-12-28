import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { rich } from "@/lib/i18n/rich";
import { msg } from "@/lib/i18n/format";
import { alternatesFor } from "@/lib/seo";
import { PageHero } from "@/components/page-hero";
import { Article } from "@/components/article";
import { CtaBand } from "@/components/cta-band";
import type { GuideSection } from "@/content/guides";
import { JsonLd } from "@/components/json-ld";
import { webPageLd } from "@/lib/schema";

export async function generateMetadata({ params }: PageProps<"/[locale]/copyright">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getT(locale);
  return {
    title: t("Copyright and reader terms"),
    description: t("What the access levels in the Ilm Academy library mean, how books are read online, and how a rights holder can contact us."),
    alternates: alternatesFor(locale, "/copyright"),
  };
}

const SECTIONS: GuideSection[] = [
  {
    id: "levels", h: msg("What the access levels mean"),
    list: [
      msg("Free: open to any signed-in student."),
      msg("Academy: open to students enrolled with the academy that provided it."),
      msg("Premium: open to students with an active Premium plan."),
    ],
  },
  {
    id: "reading", h: msg("How books are served"),
    p: [
      msg("Books are read in the browser reader rather than offered as open file links. The reader receives a short-lived link to the file that expires, so a copied address stops working."),
      msg("This protects the rights of authors and publishers."),
    ],
  },
  {
    id: "concern", h: msg("If you are a rights holder"),
    p: [
      msg("If you believe a title is listed without your permission, or in a way your permission does not allow, please tell us which book and what you would like done. We will review it promptly and take the book out of public view while we do."),
      msg("If you are an author or publisher and would like your book included, we welcome the conversation. Free, open and paid arrangements are all possible, and your terms are recorded against the title."),
    ],
  },
  {
    id: "students", h: msg("What students should do"),
    list: [
      msg("Use books for your own study."),
      msg("Do not copy or redistribute books from the reader."),
      msg("Buy a printed copy of a book when you can; many authors and publishers depend on it."),
    ],
  },
];

export default async function CopyrightPage({ params }: PageProps<"/[locale]/copyright">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  return (
    <main>
      <JsonLd data={webPageLd({ locale, path: "/copyright", type: "WebPage", name: t("Copyright and reader terms"), description: t("What the access levels in the Ilm Academy library mean, how books are read online, and how a rights holder can contact us.") })} />
      <PageHero
        crumbs={[{ label: t("Home"), path: href(locale) }, { label: t("Copyright"), path: href(locale, "/copyright") }]}
        eyebrow={t("Trust")} title={rich(t("Copyright and *reader terms.*"), "gold-shimmer pe-2")}
        blurb={t("What the access levels mean, how books are read here, and what to do if you have a concern.")}
      />
      <Article locale={locale} intro={t("Scholarly work depends on the people who write, edit and publish books. This page explains how books are read on Ilm Academy and what we ask of readers.")} sections={SECTIONS} />
      <CtaBand eyebrow={t("Browse with confidence")} title={rich(t("Every title *shows its access level.*"), "gold-shimmer")} text={t("Open the library and see the access level on each book.")}
        primary={{ label: t("Open the library"), href: href(locale, "/library") }} secondary={{ label: t("Read the FAQ"), href: href(locale, "/faq") }} />
    </main>
  );
}
