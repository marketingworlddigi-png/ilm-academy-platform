import Link from "next/link";
import { LibrarySearch } from "./library-search";
import { NavDropdown } from "./nav-dropdown";
import { href, type Locale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import type { MenuBoard } from "@/modules/library/queries";

const chevron = (
  <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" className="nav-dd-chev transition-transform group-focus-within:rotate-180 group-hover:rotate-180"><path d="M2 3.5l3 3 3-3" /></svg>
);
const arrow = <span aria-hidden="true" className="inline-block transition-transform duration-200 group-hover/row:translate-x-1 rtl:rotate-180 rtl:group-hover/row:-translate-x-1">&rarr;</span>;

/**
 * Desktop "Library" nav item. The label stays a real link to /library; hover or keyboard focus opens a panel with search,
 * the boards and their darajat, and a way into the subjects. Opened by CSS only, like the Explore dropdown beside it.
 */
export function LibraryMenu({ locale, boards, linkClass }: { locale: Locale; boards: MenuBoard[]; linkClass: string }) {
  const t = getT(locale);
  return (
    <NavDropdown>
      <Link href={href(locale, "/library")} className={`${linkClass} inline-flex items-center gap-1.5`}>
        {t("Library")}
        {chevron}
      </Link>
      {/* Library is the last item of the bar, so the panel is anchored to its end edge and opens toward the middle of the page. */}
      <div className="nav-dd-panel invisible absolute end-0 top-full z-50 w-[30rem] max-w-[calc(100vw-2.5rem)] pt-3 opacity-0 transition-all duration-150 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
        <div role="group" aria-label={t("Library menu")} className="smart-scroll max-h-[calc(100vh-9rem)] overflow-y-auto overscroll-contain rounded-[10px] border border-line bg-sheet shadow-xl">
          <div className="border-b border-line bg-surface p-3">
            <LibrarySearch action={href(locale, "/search")} label={t("Search books and courses")} submit={t("Search")} />
          </div>

          <Link href={href(locale, "/library")} className="group/row flex items-center justify-between gap-4 px-5 py-3 transition-colors hover:bg-surface">
            <span>
              <span className="block font-semibold text-ink">{t("All books and notes")}</span>
              <span className="block text-sm text-muted">{t("Every board, darja and subject")}</span>
            </span>
            <span className="text-gold-dark">{arrow}</span>
          </Link>

          {boards.map((b) => (
            <div key={b.slug} className="border-t border-line px-5 pb-3 pt-3.5">
              <Link href={href(locale, `/library/${b.slug}`)} className="group/row flex items-baseline justify-between gap-3">
                <span className="font-semibold text-primary-dark">{b.name}</span>
                <span className="flex items-center gap-2 text-xs font-semibold text-gold-dark">
                  {b.levels.length > 0 && <span className="text-muted">{t.n(b.levels.length, "{n} darja", "{n} darajat")}</span>}
                  {arrow}
                </span>
              </Link>
              {b.levels.length > 0 && (
                <ol className="mt-2 grid grid-cols-2 gap-x-3">
                  {b.levels.map((l, i) => (
                    <li key={l.slug}>
                      <Link href={href(locale, `/library/${b.slug}/${l.slug}`)} className="flex items-baseline gap-2.5 rounded-[6px] px-2 py-1.5 text-sm text-ink-soft transition-colors hover:bg-surface hover:text-ink">
                        <span aria-hidden="true" className="w-4 shrink-0 text-center font-display text-lg leading-none text-vermilion">{i + 1}</span>
                        <span className="leading-snug">{l.name}</span>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ))}

          <Link href={href(locale, "/subjects")} className="group/row flex items-center justify-between gap-4 border-t border-line bg-surface px-5 py-3 transition-colors hover:bg-line/40">
            <span>
              <span className="block font-semibold text-ink">{t("The ten subjects")}</span>
              <span className="block text-sm text-muted">{t("Nahw to Faraid, each explained")}</span>
            </span>
            <span className="text-gold-dark">{arrow}</span>
          </Link>
        </div>
      </div>
    </NavDropdown>
  );
}
