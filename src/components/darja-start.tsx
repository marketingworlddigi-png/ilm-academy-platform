import Link from "next/link";
import { dirOf, href, type Locale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { Arrow, rich } from "@/lib/i18n/rich";
import { nameFor, splitLevelName as splitName } from "@/modules/library/queries";
import { BoardTabs } from "@/components/board-tabs";

type Named = { name_en: string; name_ur: string | null; name_ar: string | null };
/** One published board with its darajat and, for each darja (same order), how many subjects it has. */
export type DarjaBoard = {
  board: Named & { slug: string };
  levels: Array<Named & { id: string; slug: string }>;
  counts: number[];
};

const EYEBROW = "text-xs font-semibold uppercase tracking-[0.22em] text-gold-deep";

/**
 * "Start from your darja": a shortcut that skips the board page and goes straight to a year of study. It lists the years (up to eight) of every
 * board that has any, each with its Urdu name, its school-system equivalent and how many subjects it has so far. With more than one board
 * there is a switcher (see BoardTabs). The caller passes only real library data, and nothing renders when no board has a darja yet.
 */
export function DarjaStart({ locale, boards }: { locale: Locale; boards: DarjaBoard[] }) {
  const t = getT(locale);
  const withYears = boards.filter((d) => d.levels.length > 0);
  if (withYears.length === 0) return null;

  const list = ({ board: b, levels: lv, counts: cs }: DarjaBoard) => (
    <ol className="m-seq-2 mt-8 grid gap-x-16 md:grid-cols-2">
      {lv.slice(0, 8).map((l, i) => {
        const n = splitName(l.name_en);
        return (
          <li key={l.id} className="m-row border-b border-line/80">
            <Link href={href(locale, `/library/${b.slug}/${l.slug}`)} className="group relative flex items-end gap-2 py-5 transition-[padding] sm:gap-3 duration-200 hover:ps-3 focus-visible:outline-2 focus-visible:outline-primary">
              <span aria-hidden="true" className="absolute inset-y-3 start-0 w-0.5 origin-center scale-y-0 bg-gold transition-transform duration-200 group-hover:scale-y-100" />
              <span aria-hidden="true" className="font-display w-8 shrink-0 text-4xl leading-none text-vermilion sm:w-10">{i + 1}</span>
              <span className="min-w-0">
                <span className="block whitespace-nowrap text-lg font-semibold leading-tight text-ink">{n.latin.split("(")[0].trim()}</span>
                <span className="block text-balance text-xs text-muted">{n.latin.includes("(") ? `${n.latin.slice(n.latin.indexOf("(")).replace(/[()]/g, "")} · ` : ""}{n.equiv ? `${n.equiv} · ` : ""}{cs[i] > 0 ? t.n(cs[i], "{n} subject", "{n} subjects") : t("Syllabus coming soon")}</span>
              </span>
              <span aria-hidden="true" className="leader m-leader" />
              {l.name_ur && <span lang="ur" dir="rtl" className="urdu shrink-0 whitespace-nowrap text-xl font-bold text-primary-dark sm:text-2xl">{l.name_ur.split("(")[0].trim()}</span>}
            </Link>
          </li>
        );
      })}
    </ol>
  );

  return (
    <section className="mx-auto max-w-6xl px-5 py-20">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className={EYEBROW}>{withYears.length > 1 ? t("Board") : nameFor(withYears[0].board, locale)}</p>
          <h2 className="m-wipe mt-2 text-4xl sm:text-6xl">{rich(t("Start from your *darja*"), "text-primary")}</h2>
        </div>
        <Link href={href(locale, "/library")} className="text-sm font-semibold text-primary hover:underline">{t("Full library")} <Arrow /></Link>
      </div>
      <div className="ornament m-orn mt-6"><span /></div>
      <BoardTabs label={t("Board")} rtl={dirOf(locale) === "rtl"}
        tabs={withYears.map((d) => ({ id: d.board.slug, label: nameFor(d.board, locale), panel: list(d) }))} />
    </section>
  );
}
