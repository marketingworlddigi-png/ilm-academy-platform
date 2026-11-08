import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { alternatesFor } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site";
import { createPublicClient } from "@/lib/supabase/public";
import { getBoard, getLevel, getSubjectBySlug, listBooks, listSubjectsForLevel, nameFor, plainName } from "@/modules/library/queries";
import { PageHero } from "@/components/page-hero";
import { EmptyState } from "@/components/ui";
import { BookCard } from "@/components/book-card";
import { JsonLd } from "@/components/json-ld";
import { getT } from "@/lib/i18n/t";

export const revalidate = 300;

async function load(b: string, lv: string, sub: string) {
  const db = createPublicClient();
  const board = await getBoard(db, b);
  const level = board ? await getLevel(db, board.id, lv) : null;
  const subject = level ? await getSubjectBySlug(db, sub) : null;
  // The subject must actually be offered at this level, otherwise the URL is not a real catalog page.
  const offered = level && subject ? (await listSubjectsForLevel(db, level.id)).some((s) => s.id === subject.id) : false;
  return { db, board, level, subject: offered ? subject : null };
}

export async function generateMetadata({ params }: PageProps<"/[locale]/library/[board]/[level]/[subject]">): Promise<Metadata> {
  const { locale, board: b, level: lv, subject: sub } = await params;
  if (!isLocale(locale)) return {};
  const t = getT(locale);
  const { board, level, subject } = await load(b, lv, sub);
  if (!board || !level || !subject) return { title: t("Not found"), robots: { index: false } };
  const v = { subject: nameFor(subject, locale), level: plainName(level, locale), board: nameFor(board, locale) };
  return {
    title: t("{subject} books: {level}, {board}", v),
    description: t("Books and notes for {subject} at {level} ({board}).", v),
    alternates: alternatesFor(locale, `/library/${board.slug}/${level.slug}/${subject.slug}`),
  };
}

export default async function SubjectPage({ params }: PageProps<"/[locale]/library/[board]/[level]/[subject]">) {
  const { locale, board: b, level: lv, subject: sub } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const { db, board, level, subject } = await load(b, lv, sub);
  if (!board || !level || !subject) notFound();
  const books = await listBooks(db, { levelId: level.id, subjectId: subject.id });
  const base = `/library/${board.slug}/${level.slug}`;
  return (
    <main>
      <PageHero
        crumbs={[
          { label: t("Home"), path: href(locale) }, { label: t("Library"), path: href(locale, "/library") },
          { label: nameFor(board, locale), path: href(locale, `/library/${board.slug}`) },
          { label: nameFor(level, locale), path: href(locale, base) },
          { label: nameFor(subject, locale), path: href(locale, `${base}/${subject.slug}`) },
        ]}
        eyebrow={t("Subject")} native={subject.name_ar ?? subject.name_ur} nativeLang={subject.name_ar ? "ar" : "ur"} title={locale === "en-pk" ? subject.name_en : nameFor(subject, locale)}
        blurb={<>{nameFor(level, locale)} &middot; {nameFor(board, locale)}</>}
      />
      <div className="mx-auto max-w-6xl px-5 py-16">
        {books.length === 0 ? (
          <EmptyState title={t("No books are listed here yet.")}>{t("Books appear here once their distribution permissions are verified.")}</EmptyState>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{books.map((bk) => <BookCard key={bk.id} book={bk} locale={locale} />)}</ul>
        )}
      </div>
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "CollectionPage", name: `${subject.name_en}: ${level.name_en}`,
        url: absoluteUrl(href(locale, `${base}/${subject.slug}`)),
        mainEntity: { "@type": "ItemList", itemListElement: books.map((bk, i) => ({ "@type": "ListItem", position: i + 1, url: absoluteUrl(href(locale, `/books/${bk.id}`)), name: bk.title })) },
      }} />
    </main>
  );
}
