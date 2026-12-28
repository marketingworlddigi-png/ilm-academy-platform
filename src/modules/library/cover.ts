import type { Locale } from "@/lib/i18n/config";
import type { AltTitle, TitleSet } from "./titles";

/**
 * What a typographic cover says, for a book that has no cover image of its own.
 * Pure, so the choices (which script leads, how large, which tone) can be tested without rendering anything.
 */
export type CoverLine = AltTitle;
export type CoverBook = TitleSet;

/** Backgrounds a cover can take. The index comes from the book id, so a book keeps the same cover on every visit. */
export const COVER_TONES = 3;

/** FNV-1a over the id: stable across runs and servers, spreads similar ids (UUIDs share long prefixes) evenly. */
export function coverTone(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % COVER_TONES;
}

function clean(s: string | null | undefined): string | null {
  const v = (s ?? "").replace(/\s+/g, " ").trim();
  return v ? v : null;
}

/**
 * The main line is the book's own script when it has one (Arabic first, then Urdu) on the English site, because a
 * printed Darse Nizami cover leads with its Arabic or Urdu title. The Urdu and Arabic sites lead with their own title.
 * The English title follows as the second line whenever the main line is not English.
 */
export function coverLines(book: CoverBook, locale: Locale): { main: CoverLine; sub: CoverLine | null } {
  const en = clean(book.title) ?? "";
  const ur = clean(book.title_ur);
  const ar = clean(book.title_ar);
  const english: CoverLine = { text: en, lang: "en" };

  let main: CoverLine = english;
  if (locale === "ur-pk") {
    if (ur) main = { text: ur, lang: "ur" };
  } else if (locale === "ar") {
    if (ar) main = { text: ar, lang: "ar" };
  } else if (ar && ar !== en) {
    main = { text: ar, lang: "ar" };
  } else if (ur && ur !== en) {
    main = { text: ur, lang: "ur" };
  }
  return { main, sub: main.lang !== "en" && en && en !== main.text ? english : null };
}

/**
 * Title size as a percentage of the cover width (used with the cqw unit, so one cover scales from a 72 px card to a
 * 220 px book page). Short titles are set large; long ones step down so five lines still fit above the author.
 * Arabic and Urdu are drawn larger than Latin at the same size, and Nastaliq is tallest, so they step down earlier.
 */
export function coverTitleSize(line: CoverLine): number {
  const n = [...line.text].length;
  if (line.lang === "en") return n <= 12 ? 15 : n <= 24 ? 12.5 : n <= 40 ? 10.5 : 9;
  const base = line.lang === "ur" ? 15 : 17;
  return n <= 10 ? base : n <= 20 ? base - 2.5 : n <= 34 ? base - 5 : base - 6;
}
