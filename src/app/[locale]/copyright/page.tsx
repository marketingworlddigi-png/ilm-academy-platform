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
    title: t("Copyright and permissions: how books reach the library"),
    description: t("Every book in the Ilm Academy library is listed only after its licence or publisher permission is recorded. How we check, what the access levels mean and how to raise a concern."),
    alternates: alternatesFor(locale, "/copyright"),
  };
}

const SECTIONS: GuideSection[] = [
  {
    id: "rule", h: msg("The rule we work by"),
    p: [
      msg("A book is listed in the library only when a licence or publisher permission for it is recorded. If the permission is missing, the book stays out of public view, however useful it might be."),
      msg("This is enforced in the database, not just in editorial practice: the library queries return only those titles that carry a valid permission record."),
    ],
    callout: { title: msg("In one line"), text: msg("If we cannot show the permission, we do not list the book.") },
  },
  {
    id: "types", h: msg("Kinds of permission"),
    p: [msg("Classical texts and modern books stand on different footing, and the record reflects that.")],
    list: [
      msg("Public domain works, such as classical texts whose authors died long ago and whose edition is itself free to share."),
      msg("Works released under an open licence by their author or publisher."),
      msg("Works shared with the written permission of the rights holder."),
      msg("Works uploaded by an academy that confirms it holds the right to share them."),
    ],
  },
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
      msg("This protects the rights of authors and publishers, and it lets us honour the terms of each permission."),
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
      <JsonLd data={webPageLd({ locale, path: "/copyright", type: "WebPage", name: t("Copyright and permissions: how books reach the library"), description: t("Every book in the Ilm Academy library is listed only after its licence or publisher permission is recorded. How we check, what the access levels mean and how to raise a concern.") })} />
      <PageHero
        crumbs={[{ label: t("Home"), path: href(locale) }, { label: t("Copyright"), path: href(locale, "/copyright") }]}
        eyebrow={t("Trust")} title={rich(t("Copyright and *permissions.*"), "gold-shimmer pe-2")}
        blurb={t("How a book reaches the library, what the access levels mean, and what to do if you have a concern.")}
      />
      <Article locale={locale} intro={t("Scholarly work depends on the people who write, edit and publish books. A library that ignores their rights does not serve students for long. This page explains the standard we hold the library to.")} sections={SECTIONS} />
      <CtaBand eyebrow={t("Browse with confidence")} title={rich(t("Every title *carries its permission.*"), "gold-shimmer")} text={t("Open the library and see the access level on each book.")}
        primary={{ label: t("Open the library"), href: href(locale, "/library") }} secondary={{ label: t("Read the FAQ"), href: href(locale, "/faq") }} />
    </main>
  );
}
