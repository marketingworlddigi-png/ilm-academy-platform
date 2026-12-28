import type { Locale } from "@/lib/i18n/config";
import { coverLines, coverTitleSize, coverTone, type CoverBook, type CoverLine } from "@/modules/library/cover";

/**
 * Cover for a book that has no cover image: its title set in its own script on lapis, ink or deep teal, inside a gold frame.
 * Decorative (the page prints the title beside it), so it is hidden from screen readers. The look scales with the box width
 * (see .bookcover in globals.css): the English title and the author appear only once the cover is wide enough to read them.
 */
export function BookCover({ book, id, author, locale, className = "" }: { book: CoverBook; id: string; author?: string | null; locale: Locale; className?: string }) {
  const { main, sub } = coverLines(book, locale);
  const by = (author ?? "").trim();
  return (
    <span aria-hidden="true" className={`bookcover ${className}`} data-tone={coverTone(id)}>
      <span className="bookcover-in">
        <span className="bookcover-title">
          <Line line={main} size={coverTitleSize(main)} className="bookcover-main" />
          {sub && <Line line={sub} size={Math.min(coverTitleSize(sub), 9.5)} className="bookcover-sub bookcover-extra" />}
        </span>
        {by && <span dir="auto" className="bookcover-by bookcover-extra">{by}</span>}
      </span>
    </span>
  );
}

function Line({ line, size, className }: { line: CoverLine; size: number; className: string }) {
  const script = line.lang === "en" ? "bookcover-en" : line.lang === "ar" ? "arabic-title" : "urdu";
  return (
    <span lang={line.lang === "en" ? undefined : line.lang} dir={line.lang === "en" ? undefined : "rtl"} className={`${className} ${script}`} style={{ fontSize: `${size}cqw` }}>
      {line.text}
    </span>
  );
}
