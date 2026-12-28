import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { alternatesFor } from "@/lib/seo";
import { createPublicClient } from "@/lib/supabase/public";
import { nameFor, listBoards, listLevels, listSubjectsForLevel } from "@/modules/library/queries";
import { EmptyState } from "@/components/ui";
import { GeoStar } from "@/components/ornaments";
import { DarjaStart } from "@/components/darja-start";
import { StageTimeline } from "@/components/stage-timeline";
import { PageHero, SectionHead } from "@/components/page-hero";
import { getT, msg } from "@/lib/i18n/t";
import { rich } from "@/lib/i18n/rich";
import { JsonLd } from "@/components/json-ld";
import { BannerSection } from "@/components/banner-section";
import { webPageLd } from "@/lib/schema";

export const revalidate = 300;

export async function generateMetadata({ params }: PageProps<"/[locale]/library">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getT(locale);
  return {
    title: t("Library: books and notes by board, level and subject"),
    description: t("Browse books and study notes organised by board, level and subject, and read them online in the browser reader."),
    alternates: alternatesFor(locale, "/library"),
  };
}

const STEPS: Array<[string, string]> = [
  [msg("Board"), msg("The body whose syllabus you follow.")],
  [msg("Darja"), msg("Your year of study within that board.")],
  [msg("Subject"), msg("Nahw, Fiqh, Hadith and the rest of the year's subjects.")],
  [msg("Book"), msg("Texts and notes, each showing its access level.")],
];

export default async function LibraryPage({ params }: PageProps<"/[locale]/library">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const db = createPublicClient();
  const boards = await listBoards(db);
  // Every board with its darajat and how many subjects each has: the board cards show the year count, and "Start from your darja" below lists the years.
  const boardData = await Promise.all(boards.map(async (b) => {
    const levels = await listLevels(db, b.id);
    const counts = await Promise.all(levels.map(async (l) => (await listSubjectsForLevel(db, l.id)).length));
    return { board: b, levels, counts };
  }));
  const levelCounts = boardData.map((d) => d.levels.length);
  return (
    <main>
      <JsonLd data={webPageLd({ locale, path: "/library", type: "CollectionPage", name: t("Library: books and notes by board, level and subject"), description: t("Browse books and study notes organised by board, level and subject, and read them online in the browser reader.") })} />
      <PageHero
        crumbs={[{ label: t("Home"), path: href(locale) }, { label: t("Library"), path: href(locale, "/library") }]}
        eyebrow={t("The library")} native="کتب خانہ"
        title={rich(t("Every book, *in its place.*"), "gold-shimmer pe-2")}
        blurb={t("Choose a board, then your darja and subject, to find books and notes. Each title shows whether it is free or Premium.")}
      />
      <BannerSection locale={locale} set="library" />
      <div className="mx-auto max-w-6xl px-5 py-16">
        <ol aria-label={t("How the library is organised")} className="mb-16 grid gap-px overflow-hidden rounded-[10px] border border-line bg-line sm:grid-cols-4">
          {STEPS.map(([title, d], i) => (
            <li key={title} className="bg-sheet p-5">
              <span aria-hidden="true" className="font-display text-4xl leading-none text-vermilion">{i + 1}</span>
              <p className="mt-2 font-semibold">{t(title)}</p>
              <p className="text-sm text-muted">{t(d)}</p>
            </li>
          ))}
        </ol>
        <SectionHead eyebrow={t("Choose a board")} title={rich(t("Start with *your syllabus*"), "text-primary")} />
        <div className="mt-10">
          {boards.length === 0 ? (
            <EmptyState title={t("The library is being prepared.")}>{t("Books will appear here soon.")}</EmptyState>
          ) : (
            <ul className="grid gap-6 md:grid-cols-2">
              {boards.map((b, i) => (
                <li key={b.id}>
                  <Link href={href(locale, `/library/${b.slug}`)} className="khatam group relative flex h-full min-h-[18rem] flex-col overflow-hidden rounded-[10px] border border-primary-dark p-8 text-white shadow-[0_30px_60px_-34px_rgba(8,47,59,0.8)] transition-[transform,box-shadow] duration-300 hover:shadow-[0_40px_70px_-30px_rgba(8,47,59,0.95)] motion-safe:hover:-translate-y-1">
                    <GeoStar className="absolute -end-16 -top-16 h-72 w-72 opacity-50 transition-opacity duration-500 group-hover:opacity-90" />
                    <span aria-hidden="true" className="gold-shimmer font-display relative text-7xl leading-none">{i + 1}</span>
                    <span className="font-display relative mt-6 block text-4xl leading-tight sm:text-5xl">{nameFor(b, locale)}</span>
                    {b.description && <span className="relative mt-3 block max-w-md text-white/75">{b.description}</span>}
                    <span className="relative mt-auto flex items-center justify-between gap-4 pt-8">
                      <span className="text-xs font-semibold uppercase tracking-[0.22em] text-gold">{levelCounts[i] > 0 ? t.n(levelCounts[i], "{n} darja", "{n} darajat") : t("Syllabus coming soon")}</span>
                      <span className="flex items-center gap-2 whitespace-nowrap font-semibold text-gold">{t("Open board")} <span aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1.5 rtl:rotate-180 rtl:group-hover:-translate-x-1.5">&rarr;</span></span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* A shortcut past the board page, straight to a year of study. Left out when no board has a darja yet. */}
      {boardData.some((d) => d.levels.length > 0) && (
        <div className="border-t border-line"><DarjaStart locale={locale} boards={boardData} /></div>
      )}

      {/* How the eight years group into four stages, with a link to the full roadmap on the Darse Nizami page. */}
      <StageTimeline locale={locale} />
    </main>
  );
}
